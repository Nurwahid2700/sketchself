import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ensurePdfWorkerConfigured, pdfjsLib } from '@/pdf/pdf-worker';
import { saveBook, findBookBySignature } from '@/db/repositories/bookRepository';
import { saveSearchIndexBatch } from '@/db/repositories/searchIndexRepository';
import { createUuid } from '@/lib/format';
import { isPdfFileCandidate, MAX_PDF_FILE_SIZE_BYTES } from '@/lib/validation';
import type { Book, SearchIndexEntry } from '@/types/models';

export interface PdfImportResult {
  book: Book;
  isDuplicate: boolean;
}

export async function openPdfDocumentFromBlob(
  blob: Blob
): Promise<PDFDocumentProxy> {
  ensurePdfWorkerConfigured();
  const data = new Uint8Array(await blob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
    isEvalSupported: false,
  });
  return loadingTask.promise;
}

export async function renderPageToBlob(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  maxWidth = 420
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.min(2, maxWidth / Math.max(1, baseViewport.width));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  page.cleanup();

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        resolve(blob);
      },
      'image/jpeg',
      0.85
    );
  });
}

export async function extractPdfSearchIndex(
  pdf: PDFDocumentProxy,
  bookId: string,
  onProgress?: (current: number, total: number) => void
): Promise<SearchIndexEntry[]> {
  const total = pdf.numPages;
  const entries: SearchIndexEntry[] = [];

  for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const text = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    page.cleanup();

    entries.push({
      id: `${bookId}:${pageNumber}`,
      bookId,
      pageNumber,
      extractedText: text,
    });
    onProgress?.(pageNumber, total);
  }

  return entries;
}

function mapPdfErrorToMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';

  if (
    name === 'PasswordException' ||
    message.toLowerCase().includes('password')
  ) {
    return 'File PDF dilindungi password dan belum didukung untuk diimpor.';
  }
  if (
    name === 'InvalidPDFException' ||
    message.toLowerCase().includes('invalid pdf')
  ) {
    return 'File PDF rusak atau formatnya tidak valid.';
  }
  if (message.toLowerCase().includes('quota')) {
    return 'Kapasitas penyimpanan perangkat penuh. Kosongkan ruang atau buat cadangan terlebih dahulu.';
  }
  return 'Gagal membaca file PDF. Pastikan file tidak rusak dan berformat PDF yang valid.';
}

async function hasPdfHeader(file: File): Promise<boolean> {
  const head = await file.slice(0, 1024).text();
  return head.includes('%PDF-');
}

export async function importPdfBook(
  file: File,
  options?: {
    allowDuplicate?: boolean;
    onProgress?: (stage: string, percent: number) => void;
  }
): Promise<PdfImportResult> {
  if (!isPdfFileCandidate(file)) {
    throw new Error('Format file tidak didukung. Pilih file dengan ekstensi .pdf.');
  }
  if (file.size === 0) {
    throw new Error('File PDF kosong dan tidak dapat dibaca.');
  }
  if (file.size > MAX_PDF_FILE_SIZE_BYTES) {
    throw new Error('Ukuran file PDF melebihi batas 150 MB.');
  }

  const validHeader = await hasPdfHeader(file);
  if (!validHeader) {
    throw new Error('File bukan dokumen PDF yang valid meskipun berekstensi .pdf.');
  }

  if (!options?.allowDuplicate) {
    const existing = await findBookBySignature(file.name, file.size);
    if (existing) {
      return { book: existing, isDuplicate: true };
    }
  }

  options?.onProgress?.('Memeriksa dokumen PDF...', 15);
  let pdf: PDFDocumentProxy | null = null;

  try {
    pdf = await openPdfDocumentFromBlob(file);
    const pageCount = pdf.numPages;
    if (pageCount < 1) {
      throw new Error('Dokumen PDF tidak memiliki halaman.');
    }

    options?.onProgress?.('Membuat sampul buku...', 35);
    let coverBlob: Blob | null = null;
    try {
      coverBlob = await renderPageToBlob(pdf, 1, 420);
    } catch {
      coverBlob = null;
    }

    const bookId = createUuid();
    const cleanTitle = file.name.replace(/\.pdf$/i, '').trim() || 'Buku Tanpa Judul';
    const now = Date.now();

    const book: Book = {
      id: bookId,
      title: cleanTitle,
      originalFileName: file.name,
      fileBlob: file,
      coverBlob,
      pageCount,
      lastReadPage: 1,
      isDummy: false,
      fileSize: file.size,
      createdAt: now,
      updatedAt: now,
    };

    options?.onProgress?.('Mengindeks teks untuk pencarian lokal...', 55);
    const indexEntries = await extractPdfSearchIndex(pdf, bookId, (curr, total) => {
      const pct = 55 + Math.round((curr / total) * 35);
      options?.onProgress?.(`Mengindeks halaman ${curr} dari ${total}...`, pct);
    });

    options?.onProgress?.('Menyimpan ke penyimpanan lokal...', 95);
    await saveBook(book);
    await saveSearchIndexBatch(indexEntries);
    options?.onProgress?.('Selesai', 100);

    return { book, isDuplicate: false };
  } catch (err) {
    throw new Error(mapPdfErrorToMessage(err));
  } finally {
    if (pdf) {
      await pdf.destroy();
    }
  }
}
