import JSZip from 'jszip';
import { db, type SketchShelfDatabase } from '@/db/database';
import { readBlobAsArrayBuffer } from '@/crypto/encryption';
import type {
  AppSettings,
  Book,
  DrawingPalette,
  InsertItem,
  ReadingProgress,
  SearchIndexEntry,
  VaultConfig,
  VaultFolder,
  VaultItem,
} from '@/types/models';

export const BACKUP_FORMAT_ID = 'sketchshelf-backup';
export const BACKUP_FORMAT_VERSION = 1;

export type RestoreStrategy = 'replace' | 'merge';

interface SerializedBookMeta extends Omit<Book, 'fileBlob' | 'coverBlob'> {
  pdfPath: string;
  coverPath: string | null;
}

interface SerializedInsertMeta
  extends Omit<InsertItem, 'contentBlob' | 'thumbnailBlob'> {
  contentPath: string;
  contentType: string;
  thumbnailPath: string | null;
}

export interface BackupManifest {
  format: string;
  version: number;
  exportedAt: number;
  counts: {
    books: number;
    inserts: number;
    palettes: number;
    vaultFolders: number;
    vaultItems: number;
  };
  books: SerializedBookMeta[];
  inserts: SerializedInsertMeta[];
  readingProgress: ReadingProgress[];
  drawingPalettes: DrawingPalette[];
  appSettings: AppSettings | null;
  searchIndex: SearchIndexEntry[];
  vaultConfig: VaultConfig | null;
  vaultFolders: VaultFolder[];
  vaultItems: VaultItem[];
}

export interface BackupValidationSummary {
  manifest: BackupManifest;
  booksToRestore: Book[];
  insertsToRestore: InsertItem[];
}

export function buildBackupFileName(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `sketchshelf-backup-${yyyy}-${mm}-${dd}.zip`;
}

export async function exportBackupZip(
  database: SketchShelfDatabase = db
): Promise<Blob> {
  const zip = new JSZip();

  const [
    books,
    inserts,
    readingProgress,
    drawingPalettes,
    appSettings,
    searchIndex,
    vaultConfig,
    vaultFolders,
    vaultItems,
  ] = await Promise.all([
    database.books.toArray(),
    database.inserts.toArray(),
    database.readingProgress.toArray(),
    database.drawingPalettes.toArray(),
    database.appSettings.get('default'),
    database.searchIndex.toArray(),
    database.vaultConfig.get('default'),
    database.vaultFolders.toArray(),
    database.vaultItems.toArray(),
  ]);

  const serializedBooks: SerializedBookMeta[] = [];
  for (const book of books) {
    const pdfPath = `books/${book.id}.pdf`;
    zip.file(pdfPath, await readBlobAsArrayBuffer(book.fileBlob));

    let coverPath: string | null = null;
    if (book.coverBlob) {
      coverPath = `covers/${book.id}.jpg`;
      zip.file(coverPath, await readBlobAsArrayBuffer(book.coverBlob));
    }

    const { fileBlob: _f, coverBlob: _c, ...rest } = book;
    serializedBooks.push({ ...rest, pdfPath, coverPath });
  }

  const serializedInserts: SerializedInsertMeta[] = [];
  for (const ins of inserts) {
    const contentPath = `inserts/${ins.id}.bin`;
    zip.file(contentPath, await readBlobAsArrayBuffer(ins.contentBlob));

    let thumbnailPath: string | null = null;
    if (ins.thumbnailBlob) {
      thumbnailPath = `inserts/${ins.id}.thumb.jpg`;
      zip.file(thumbnailPath, await readBlobAsArrayBuffer(ins.thumbnailBlob));
    }

    const { contentBlob: _cb, thumbnailBlob: _tb, ...rest } = ins;
    serializedInserts.push({
      ...rest,
      contentPath,
      contentType: ins.contentBlob.type || 'application/octet-stream',
      thumbnailPath,
    });
  }

  const manifest: BackupManifest = {
    format: BACKUP_FORMAT_ID,
    version: BACKUP_FORMAT_VERSION,
    exportedAt: Date.now(),
    counts: {
      books: serializedBooks.length,
      inserts: serializedInserts.length,
      palettes: drawingPalettes.length,
      vaultFolders: vaultFolders.length,
      vaultItems: vaultItems.length,
    },
    books: serializedBooks,
    inserts: serializedInserts,
    readingProgress,
    drawingPalettes,
    appSettings: appSettings ?? null,
    searchIndex,
    vaultConfig: vaultConfig ?? null,
    vaultFolders,
    vaultItems,
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function parseAndValidateBackupZip(
  file: Blob
): Promise<BackupValidationSummary> {
  if (file.size === 0) {
    throw new Error('File cadangan kosong.');
  }

  let zip: JSZip;
  try {
    const buf = await readBlobAsArrayBuffer(file);
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new Error('File cadangan rusak atau bukan arsip ZIP yang valid.');
  }

  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) {
    throw new Error('Arsip tidak memiliki manifest.json SketchShelf.');
  }

  let manifest: BackupManifest;
  try {
    const raw = await manifestFile.async('string');
    manifest = JSON.parse(raw) as BackupManifest;
  } catch {
    throw new Error('Format manifest.json di dalam cadangan rusak.');
  }

  if (manifest.format !== BACKUP_FORMAT_ID) {
    throw new Error('File ini bukan cadangan SketchShelf yang dikenali.');
  }
  if (manifest.version !== BACKUP_FORMAT_VERSION) {
    throw new Error(
      `Versi cadangan (${String(manifest.version)}) tidak kompatibel dengan versi aplikasi saat ini.`
    );
  }
  if (
    !Array.isArray(manifest.books) ||
    !Array.isArray(manifest.inserts) ||
    !Array.isArray(manifest.readingProgress) ||
    !Array.isArray(manifest.drawingPalettes) ||
    !Array.isArray(manifest.searchIndex) ||
    !Array.isArray(manifest.vaultFolders) ||
    !Array.isArray(manifest.vaultItems)
  ) {
    throw new Error('Struktur data cadangan tidak lengkap atau rusak.');
  }

  const booksToRestore: Book[] = [];
  for (const meta of manifest.books) {
    const pdfEntry = zip.file(meta.pdfPath);
    if (!pdfEntry) {
      throw new Error(`File PDF untuk buku "${meta.title}" hilang di cadangan.`);
    }
    const pdfBuf = await pdfEntry.async('arraybuffer');
    const fileBlob = new Blob([pdfBuf], { type: 'application/pdf' });

    let coverBlob: Blob | null = null;
    if (meta.coverPath) {
      const coverEntry = zip.file(meta.coverPath);
      if (coverEntry) {
        const coverBuf = await coverEntry.async('arraybuffer');
        coverBlob = new Blob([coverBuf], { type: 'image/jpeg' });
      }
    }

    const { pdfPath: _p, coverPath: _cp, ...bookFields } = meta;
    booksToRestore.push({
      ...bookFields,
      fileBlob,
      coverBlob,
    });
  }

  const insertsToRestore: InsertItem[] = [];
  for (const meta of manifest.inserts) {
    const contentEntry = zip.file(meta.contentPath);
    if (!contentEntry) {
      throw new Error('File konten selipan hilang di dalam cadangan.');
    }
    const contentBuf = await contentEntry.async('arraybuffer');
    const contentBlob = new Blob([contentBuf], {
      type: meta.contentType || 'application/octet-stream',
    });

    let thumbnailBlob: Blob | null = null;
    if (meta.thumbnailPath) {
      const thumbEntry = zip.file(meta.thumbnailPath);
      if (thumbEntry) {
        const thumbBuf = await thumbEntry.async('arraybuffer');
        thumbnailBlob = new Blob([thumbBuf], { type: 'image/jpeg' });
      }
    }

    const {
      contentPath: _cp,
      contentType: _ct,
      thumbnailPath: _tp,
      ...insertFields
    } = meta;
    insertsToRestore.push({
      ...insertFields,
      contentBlob,
      thumbnailBlob,
    });
  }

  return {
    manifest,
    booksToRestore,
    insertsToRestore,
  };
}

export async function restoreBackupFromSummary(
  summary: BackupValidationSummary,
  strategy: RestoreStrategy,
  database: SketchShelfDatabase = db
): Promise<void> {
  const { manifest, booksToRestore, insertsToRestore } = summary;

  await database.transaction(
    'rw',
    [
      database.books,
      database.inserts,
      database.readingProgress,
      database.drawingPalettes,
      database.appSettings,
      database.searchIndex,
      database.vaultConfig,
      database.vaultFolders,
      database.vaultItems,
    ],
    async () => {
      if (strategy === 'replace') {
        await Promise.all([
          database.books.clear(),
          database.inserts.clear(),
          database.readingProgress.clear(),
          database.drawingPalettes.clear(),
          database.searchIndex.clear(),
          database.vaultFolders.clear(),
          database.vaultItems.clear(),
          database.vaultConfig.clear(),
        ]);

        if (booksToRestore.length > 0) {
          await database.books.bulkPut(booksToRestore);
        }
        if (insertsToRestore.length > 0) {
          await database.inserts.bulkPut(insertsToRestore);
        }
        if (manifest.readingProgress.length > 0) {
          await database.readingProgress.bulkPut(manifest.readingProgress);
        }
        if (manifest.drawingPalettes.length > 0) {
          await database.drawingPalettes.bulkPut(manifest.drawingPalettes);
        }
        if (manifest.searchIndex.length > 0) {
          await database.searchIndex.bulkPut(manifest.searchIndex);
        }
        if (manifest.appSettings) {
          await database.appSettings.put({
            ...manifest.appSettings,
            onboardingCompleted: true,
          });
        }
        if (manifest.vaultConfig) {
          await database.vaultConfig.put(manifest.vaultConfig);
        }
        if (manifest.vaultFolders.length > 0) {
          await database.vaultFolders.bulkPut(manifest.vaultFolders);
        }
        if (manifest.vaultItems.length > 0) {
          await database.vaultItems.bulkPut(manifest.vaultItems);
        }
        return;
      }

      // Safe merge strategy: avoid duplicate dummy books, preserve existing vaultConfig if present
      const existingDummy = await database.books.filter((b) => b.isDummy).first();
      const filteredBooks = booksToRestore.filter(
        (b) => !(b.isDummy && existingDummy && b.id !== existingDummy.id)
      );
      if (filteredBooks.length > 0) {
        await database.books.bulkPut(filteredBooks);
      }
      if (insertsToRestore.length > 0) {
        await database.inserts.bulkPut(insertsToRestore);
      }
      if (manifest.readingProgress.length > 0) {
        await database.readingProgress.bulkPut(manifest.readingProgress);
      }
      if (manifest.drawingPalettes.length > 0) {
        await database.drawingPalettes.bulkPut(manifest.drawingPalettes);
      }
      if (manifest.searchIndex.length > 0) {
        await database.searchIndex.bulkPut(manifest.searchIndex);
      }

      const existingVaultConfig = await database.vaultConfig.get('default');
      if (!existingVaultConfig && manifest.vaultConfig) {
        await database.vaultConfig.put(manifest.vaultConfig);
      }
      if (manifest.vaultFolders.length > 0) {
        await database.vaultFolders.bulkPut(manifest.vaultFolders);
      }
      if (manifest.vaultItems.length > 0) {
        await database.vaultItems.bulkPut(manifest.vaultItems);
      }
    }
  );
}
