import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookPlus, Library, Search, X } from 'lucide-react';
import {
  deleteBookCascade,
  listBooks,
  renameBook,
} from '@/db/repositories/bookRepository';
import { countInsertsForBook } from '@/db/repositories/insertRepository';
import { ensureDummyBookExists } from '@/pdf/dummy-book';
import { importPdfBook } from '@/pdf/pdf-loader';
import { BookCard } from '@/features/library/BookCard';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/feedback/Toast';
import type { Book } from '@/types/models';

export function LibraryPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [books, setBooks] = useState<Book[]>([]);
  const [searchFilter, setSearchFilter] = useState(() => {
    try {
      return sessionStorage.getItem('sketchshelf_library_filter') ?? '';
    } catch {
      return '';
    }
  });
  const [isLoading, setIsLoading] = useState(true);
  const [importProgress, setImportProgress] = useState<{
    stage: string;
    percent: number;
  } | null>(null);

  const [duplicateFile, setDuplicateFile] = useState<File | null>(null);
  const [renameTarget, setRenameTarget] = useState<Book | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{
    book: Book;
    insertCount: number;
  } | null>(null);

  const loadBooks = useCallback(async () => {
    setIsLoading(true);
    try {
      await ensureDummyBookExists();
      const items = await listBooks();
      setBooks(items);
    } catch {
      showToast('Gagal memuat daftar buku dari penyimpanan lokal.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  // Restore scroll position when returning from Reader
  useEffect(() => {
    if (isLoading) return;
    try {
      const savedY = sessionStorage.getItem('sketchshelf_library_scroll');
      if (savedY) {
        const y = Number.parseInt(savedY, 10);
        if (!Number.isNaN(y) && y > 0) {
          window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
        }
        sessionStorage.removeItem('sketchshelf_library_scroll');
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }, [isLoading]);

  const handleFilterChange = (val: string) => {
    setSearchFilter(val);
    try {
      sessionStorage.setItem('sketchshelf_library_filter', val);
    } catch {
      // Ignore
    }
  };

  const processUpload = async (file: File, allowDuplicate = false) => {
    setImportProgress({ stage: 'Memulai impor...', percent: 5 });
    try {
      const result = await importPdfBook(file, {
        allowDuplicate,
        onProgress: (stage, percent) => setImportProgress({ stage, percent }),
      });
      if (result.isDuplicate) {
        setDuplicateFile(file);
        return;
      }
      showToast(`"${result.book.title}" ditambahkan ke rak buku.`, 'success');
      await loadBooks();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengunggah PDF.',
        'error'
      );
    } finally {
      setImportProgress(null);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processUpload(file, false);
  };

  const handleOpenBook = (book: Book) => {
    try {
      sessionStorage.setItem('sketchshelf_library_scroll', String(window.scrollY));
      sessionStorage.setItem('sketchshelf_reader_origin', '/');
    } catch {
      // Ignore
    }
    navigate(`/read/${book.id}`);
  };

  const handleStartRename = (book: Book) => {
    setRenameTarget(book);
    setRenameValue(book.title);
  };

  const handleConfirmRename = async () => {
    if (!renameTarget) return;
    try {
      await renameBook(renameTarget.id, renameValue);
      setRenameTarget(null);
      showToast('Judul buku diperbarui.', 'success');
      await loadBooks();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengganti nama buku.',
        'error'
      );
    }
  };

  const handleStartDelete = async (book: Book) => {
    if (book.isDummy) {
      showToast(
        'Buku panduan bawaan tidak dapat dihapus agar selalu tersedia offline.',
        'info'
      );
      return;
    }
    const insertCount = await countInsertsForBook(book.id);
    setDeleteTarget({ book, insertCount });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteBookCascade(deleteTarget.book.id);
      setDeleteTarget(null);
      showToast('Buku dan selipan terkait telah dihapus.', 'success');
      await loadBooks();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menghapus buku.',
        'error'
      );
    }
  };

  const filteredBooks = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return books;
    return books.filter((b) => b.title.toLowerCase().includes(q));
  }, [books, searchFilter]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Rak Buku</h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Koleksi materi digital art dan catatan belajar Anda
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchFilter}
              onChange={(e) => handleFilterChange(e.target.value)}
              placeholder="Filter rak buku..."
              aria-label="Filter rak buku"
              className="rounded-xl bg-card border border-border pl-9 pr-8 py-2 text-sm text-text placeholder:text-text-secondary/70 w-44 sm:w-56"
            />
            {searchFilter && (
              <button
                type="button"
                onClick={() => handleFilterChange('')}
                aria-label="Hapus filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-text-secondary hover:text-text"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Unggah file PDF"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importProgress !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-accent text-accent-text px-4 py-2.5 text-sm font-semibold shadow-soft hover:opacity-95 disabled:opacity-60 transition-opacity"
          >
            <BookPlus className="w-4 h-4" />
            <span>Tambah Buku PDF</span>
          </button>
        </div>
      </header>

      {importProgress && (
        <div
          role="status"
          className="rounded-card bg-card border border-border p-4 shadow-soft"
        >
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="font-medium">{importProgress.stage}</span>
            <span className="text-text-secondary">{importProgress.percent}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-bg overflow-hidden">
            <div
              className="h-full bg-accent transition-all duration-200"
              style={{ width: `${importProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="aspect-[3/4] rounded-card bg-card border border-border animate-pulse"
            />
          ))}
        </div>
      ) : filteredBooks.length === 0 ? (
        <div className="rounded-card bg-card border border-border p-8 text-center shadow-soft">
          <Library className="w-10 h-10 mx-auto text-text-secondary mb-3" />
          <h2 className="font-semibold text-base">
            {books.length === 0 ? 'Rak buku masih kosong' : 'Buku tidak ditemukan'}
          </h2>
          <p className="text-sm text-text-secondary mt-1 mb-4">
            {books.length === 0
              ? 'Unggah file PDF pertama Anda untuk mulai membaca dan membuat selipan visual.'
              : 'Tidak ada judul buku yang cocok dengan filter pencarian Anda.'}
          </p>
          {books.length === 0 && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-accent text-accent-text px-4 py-2.5 text-sm font-semibold"
            >
              <BookPlus className="w-4 h-4" />
              <span>Unggah PDF Pertama</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {filteredBooks.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              onOpen={handleOpenBook}
              onRename={handleStartRename}
              onDelete={handleStartDelete}
            />
          ))}
        </div>
      )}

      {/* Duplicate confirmation dialog */}
      <Dialog
        open={duplicateFile !== null}
        onClose={() => setDuplicateFile(null)}
        title="Buku Sudah Ada"
      >
        <p className="text-sm text-text-secondary mb-4">
          File <strong>{duplicateFile?.name}</strong> dengan ukuran yang sama
          sudah ada di rak buku. Tetap tambahkan sebagai salinan baru?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDuplicateFile(null)}
            className="px-4 py-2 rounded-xl border border-border text-sm font-medium hover:bg-bg"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              const file = duplicateFile;
              setDuplicateFile(null);
              if (file) void processUpload(file, true);
            }}
            className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
          >
            Tetap Tambahkan
          </button>
        </div>
      </Dialog>

      {/* Rename dialog */}
      <Dialog
        open={renameTarget !== null}
        onClose={() => setRenameTarget(null)}
        title="Ganti Nama Buku"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleConfirmRename();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="rename-book-input" className="block text-sm font-medium mb-1.5">
              Judul Baru
            </label>
            <input
              id="rename-book-input"
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              required
              className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm text-text"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="px-4 py-2 rounded-xl border border-border text-sm font-medium hover:bg-bg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
            >
              Simpan
            </button>
          </div>
        </form>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Buku?"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-secondary">
            Anda akan menghapus <strong>{deleteTarget?.book.title}</strong> dari
            rak buku.
          </p>
          {deleteTarget && deleteTarget.insertCount > 0 && (
            <p className="text-sm text-accent bg-bg border border-border rounded-xl p-3">
              Buku ini memiliki <strong>{deleteTarget.insertCount}</strong>{' '}
              selipan visual yang juga akan ikut terhapus permanen.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl border border-border text-sm font-medium hover:bg-bg"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
            >
              Hapus Permanen
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
