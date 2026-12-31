import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  Brush,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Moon,
  RotateCcw,
  Search,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getBookById } from '@/db/repositories/bookRepository';
import {
  getReadingProgress,
  saveReadingProgress,
} from '@/db/repositories/progressRepository';
import {
  searchBookText,
  type SearchMatch,
} from '@/db/repositories/searchIndexRepository';
import {
  deleteInsert,
  listInsertsForBook,
  saveInsert,
  updateInsert,
} from '@/db/repositories/insertRepository';
import { openPdfDocumentFromBlob } from '@/pdf/pdf-loader';
import { PageFlipAdapter } from '@/pdf/page-flip-adapter';
import { vaultSession } from '@/crypto/vault-session';
import { validatePageNumberInput } from '@/lib/validation';
import { createNewInsertRecord } from '@/features/inserts/insertHelpers';
import { InsertOverlay } from '@/features/inserts/InsertOverlay';
import { DrawingCanvasModal } from '@/features/canvas/DrawingCanvasModal';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/feedback/Toast';
import type { Book, InsertItem } from '@/types/models';

export function ReaderPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const stageRef = useRef<HTMLDivElement>(null);
  const flipContainerRef = useRef<HTMLDivElement>(null);
  const insertImageInputRef = useRef<HTMLInputElement>(null);
  const adapterRef = useRef<PageFlipAdapter | null>(null);
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [book, setBook] = useState<Book | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [inserts, setInserts] = useState<InsertItem[]>([]);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [readerDark, setReaderDark] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<SearchMatch[] | null>(null);
  const [vaultPromptOpen, setVaultPromptOpen] = useState(false);
  const [pendingVaultSecret, setPendingVaultSecret] = useState<string | null>(null);

  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    height: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));

  useEffect(() => {
    const onResize = () => {
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!bookId) {
        setLoadingError('ID buku tidak ditemukan.');
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setLoadingError(null);
      try {
        const loadedBook = await getBookById(bookId);
        if (!loadedBook) {
          if (!cancelled) {
            setLoadingError('Buku tidak ditemukan di penyimpanan lokal.');
            setIsLoading(false);
          }
          return;
        }
        const [progress, loadedInserts, pdf] = await Promise.all([
          getReadingProgress(bookId),
          listInsertsForBook(bookId),
          openPdfDocumentFromBlob(loadedBook.fileBlob),
        ]);

        if (cancelled) {
          await pdf.destroy();
          return;
        }

        pdfRef.current = pdf;
        setBook(loadedBook);
        setInserts(loadedInserts);
        setPdfDoc(pdf);
        setCurrentPage(
          Math.max(
            1,
            Math.min(pdf.numPages, progress?.currentPage ?? loadedBook.lastReadPage ?? 1)
          )
        );
        setZoom(progress?.zoom ?? 1);
      } catch (err) {
        if (!cancelled) {
          setLoadingError(
            err instanceof Error ? err.message : 'Gagal membuka dokumen PDF.'
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();

    return () => {
      cancelled = true;
      if (pdfRef.current) {
        void pdfRef.current.destroy();
        pdfRef.current = null;
      }
    };
  }, [bookId]);

  const latestProgressRef = useRef<{ bookId: string; page: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!book) return;
    latestProgressRef.current = { bookId: book.id, page: currentPage, zoom };
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void saveReadingProgress(book.id, currentPage, zoom);
    }, 350);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [book, currentPage, zoom]);

  // Flush latest reading progress on unmount so quick navigation never loses the last page
  useEffect(() => {
    return () => {
      const latest = latestProgressRef.current;
      if (latest) {
        void saveReadingProgress(latest.bookId, latest.page, latest.zoom);
      }
    };
  }, []);

  const isPortrait =
    viewportSize.width < 768 || viewportSize.height > viewportSize.width * 1.15;
  const pageSlotWidth = isPortrait
    ? Math.min(540, viewportSize.width - 32)
    : Math.min(480, Math.floor((viewportSize.width - 96) / 2));
  const pageSlotHeight = Math.min(
    viewportSize.height - 96,
    Math.round(pageSlotWidth * 1.414)
  );

  useEffect(() => {
    if (!pdfDoc || !flipContainerRef.current) return;

    const adapter = new PageFlipAdapter({
      container: flipContainerRef.current,
      pdf: pdfDoc,
      initialPage: currentPage,
      pageWidth: pageSlotWidth,
      pageHeight: pageSlotHeight,
      isPortrait,
      onPageChange: (page) => setCurrentPage(page),
      onInitError: (err) => setLoadingError(err.message),
    });
    adapterRef.current = adapter;

    return () => {
      adapter.destroy();
      adapterRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfDoc, isPortrait, pageSlotWidth, pageSlotHeight]);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
    }
    if (searchOpen || vaultPromptOpen || canvasOpen || zoom !== 1) return;
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3500);
  }, [searchOpen, vaultPromptOpen, canvasOpen, zoom]);

  useEffect(() => {
    if (controlsVisible) {
      scheduleHideControls();
    }
    return () => {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [controlsVisible, scheduleHideControls]);

  const handleBackToLibrary = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (book) {
      try {
        await saveReadingProgress(book.id, currentPage, zoom);
      } catch {
        // Ignore progress save errors on exit
      }
      latestProgressRef.current = null;
    }
    let origin = '/';
    try {
      origin = sessionStorage.getItem('sketchshelf_reader_origin') || '/';
    } catch {
      // Ignore sessionStorage restrictions.
    }
    if (window.history.length > 1 && window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate(origin, { replace: true });
    }
  }, [book, currentPage, navigate, zoom]);

  const revealControls = () => {
    setControlsVisible(true);
    scheduleHideControls();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (searchOpen || vaultPromptOpen || canvasOpen) return;
      if (e.key === 'ArrowRight') {
        adapterRef.current?.flipNext();
        revealControls();
      } else if (e.key === 'ArrowLeft') {
        adapterRef.current?.flipPrev();
        revealControls();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleJumpOrSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!book || !pdfDoc) return;
    const rawQuery = searchInput;
    const trimmed = rawQuery.trim();
    if (!trimmed) return;

    if (book.isDummy) {
      const matchesVault = await vaultSession.verifyPasswordOnly(rawQuery);
      if (matchesVault) {
        setSearchInput('');
        setSearchResults(null);
        setSearchOpen(false);
        setPendingVaultSecret(rawQuery);
        setVaultPromptOpen(true);
        return;
      }
    }

    if (/^\d+$/.test(trimmed)) {
      const targetPage = validatePageNumberInput(trimmed, pdfDoc.numPages);
      if (targetPage === null) {
        showToast(`Nomor halaman harus antara 1 dan ${pdfDoc.numPages}.`, 'error');
        return;
      }
      adapterRef.current?.flipToPage(targetPage);
      setCurrentPage(targetPage);
      setSearchOpen(false);
      setSearchResults(null);
      setSearchInput('');
      return;
    }

    const results = await searchBookText(book.id, trimmed);
    setSearchResults(results);
    setSearchInput('');
  };

  const handleConfirmOpenVault = async () => {
    const secret = pendingVaultSecret;
    setPendingVaultSecret(null);
    setVaultPromptOpen(false);
    if (!secret) return;

    const unlocked = await vaultSession.verifyAndUnlock(secret);
    if (!unlocked) {
      showToast('Gagal membuka ruang privasi.', 'error');
      return;
    }
    navigate('/vault');
  };

  const refreshInserts = async () => {
    if (!book) return;
    setInserts(await listInsertsForBook(book.id));
  };

  const handleInsertImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !book) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih file gambar yang valid (PNG, JPG, WebP).', 'error');
      return;
    }
    const existingCountOnPage = inserts.filter(
      (i) => i.pageNumber === currentPage
    ).length;
    const record = createNewInsertRecord({
      bookId: book.id,
      pageNumber: currentPage,
      type: 'image',
      contentBlob: file,
      existingCountOnPage,
    });
    await saveInsert(record);
    await refreshInserts();
    showToast(`Selipan gambar ditambahkan ke halaman ${currentPage}.`, 'success');
  };

  const handleSaveCanvasInsert = async (blob: Blob) => {
    if (!book) return;
    const existingCountOnPage = inserts.filter(
      (i) => i.pageNumber === currentPage
    ).length;
    const record = createNewInsertRecord({
      bookId: book.id,
      pageNumber: currentPage,
      type: 'drawing',
      contentBlob: blob,
      existingCountOnPage,
    });
    await saveInsert(record);
    await refreshInserts();
    showToast(`Catatan kanvas diselipkan di halaman ${currentPage}.`, 'success');
  };

  const handleUpdateInsert = async (
    id: string,
    patch: Partial<Omit<InsertItem, 'id' | 'bookId' | 'createdAt'>>
  ) => {
    await updateInsert(id, patch);
    await refreshInserts();
  };

  const handleDeleteInsert = async (id: string) => {
    await deleteInsert(id);
    await refreshInserts();
    showToast('Selipan dihapus.', 'success');
  };

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
        <p className="text-sm text-text-secondary">Membuka buku...</p>
      </div>
    );
  }

  if (loadingError || !book || !pdfDoc) {
    return (
      <div className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-card bg-card border border-border p-6 shadow-soft text-center space-y-4">
          <h1 className="text-lg font-bold">Gagal Membuka Buku</h1>
          <p className="text-sm text-text-secondary">
            {loadingError ?? 'Dokumen tidak dapat dimuat.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 rounded-xl bg-accent text-accent-text px-4 py-2 text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Rak Buku</span>
          </button>
        </div>
      </div>
    );
  }

  const visibleInserts = inserts.filter((ins) =>
    isPortrait
      ? ins.pageNumber === currentPage
      : ins.pageNumber === currentPage || ins.pageNumber === currentPage + 1
  );

  return (
    <div
      className={`min-h-dvh flex flex-col relative select-none transition-colors ${
        readerDark ? 'bg-[#171614] text-[#F2EFEA]' : 'bg-bg text-text'
      }`}
    >
      {/* Persistent subtle back pill when reader controls auto-hide */}
      {!controlsVisible && (
        <button
          type="button"
          onClick={() => void handleBackToLibrary()}
          aria-label="Kembali ke Rak Buku"
          className="fixed top-3 left-3 z-30 inline-flex items-center gap-1.5 rounded-full bg-card/85 backdrop-blur border border-border px-3 py-1.5 text-xs font-medium text-text shadow-soft hover:bg-card transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Rak Buku</span>
        </button>
      )}

      {/* Top reader bar */}
      <header
        className={`fixed top-0 inset-x-0 z-30 transition-all duration-200 ${
          controlsVisible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 -translate-y-full pointer-events-none'
        }`}
      >
        <div className="bg-card/95 backdrop-blur border-b border-border px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => void handleBackToLibrary()}
              aria-label="Kembali ke Rak Buku"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl hover:bg-bg text-text transition-colors shrink-0 text-sm font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Kembali</span>
            </button>
            <h1 className="text-sm sm:text-base font-semibold truncate text-text">
              {book.title}
            </h1>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <input
              ref={insertImageInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleInsertImageUpload(e)}
              className="hidden"
              aria-label="Unggah gambar selipan"
            />
            <button
              type="button"
              onClick={() => insertImageInputRef.current?.click()}
              aria-label="Selipkan gambar"
              title="Selipkan gambar"
              className="p-2 rounded-xl hover:bg-bg text-text transition-colors"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCanvasOpen(true);
                setControlsVisible(true);
              }}
              aria-label="Gambar selipan di kanvas"
              title="Gambar di kanvas"
              className="p-2 rounded-xl hover:bg-bg text-text transition-colors"
            >
              <Brush className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen(true);
                setControlsVisible(true);
              }}
              aria-label="Cari atau lompat halaman"
              className="p-2 rounded-xl hover:bg-bg text-text transition-colors"
              title="Cari / lompat halaman"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))
              }
              aria-label="Perkecil tampilan"
              className="p-2 rounded-xl hover:bg-bg text-text transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset zoom"
              className="px-2 py-1 rounded-lg text-xs font-medium hover:bg-bg text-text"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))
              }
              aria-label="Perbesar tampilan"
              className="p-2 rounded-xl hover:bg-bg text-text transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setReaderDark((d) => !d)}
              aria-label={
                readerDark ? 'Matikan mode baca gelap' : 'Aktifkan mode baca gelap'
              }
              className="p-2 rounded-xl hover:bg-bg text-text transition-colors"
            >
              {readerDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Book Stage */}
      <div
        ref={stageRef}
        onClick={revealControls}
        className="flex-1 flex items-center justify-center overflow-auto p-4 relative"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            adapterRef.current?.flipPrev();
          }}
          aria-label="Halaman sebelumnya"
          className="hidden sm:flex items-center justify-center w-12 h-24 rounded-r-2xl bg-card/60 hover:bg-card border border-border text-text absolute left-2 top-1/2 -translate-y-1/2 z-20 transition-opacity"
          style={{ opacity: controlsVisible ? 0.95 : 0.25 }}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        {/* Flipbook wrapper with zoom and page inserts */}
        <div
          className="transition-transform duration-150 origin-center relative"
          style={{
            transform: `scale(${zoom})`,
            filter: readerDark ? 'brightness(0.88) contrast(1.04)' : undefined,
          }}
        >
          <div
            ref={flipContainerRef}
            className="shadow-soft-lg rounded-sm overflow-hidden"
          />
          <InsertOverlay
            inserts={visibleInserts}
            totalPages={pdfDoc.numPages}
            containerWidth={isPortrait ? pageSlotWidth : pageSlotWidth * 2}
            containerHeight={pageSlotHeight}
            onLockFlip={(locked) =>
              adapterRef.current?.setInteractionLocked(locked)
            }
            onUpdateInsert={handleUpdateInsert}
            onDeleteInsert={handleDeleteInsert}
          />
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            adapterRef.current?.flipNext();
          }}
          aria-label="Halaman berikutnya"
          className="hidden sm:flex items-center justify-center w-12 h-24 rounded-l-2xl bg-card/60 hover:bg-card border border-border text-text absolute right-2 top-1/2 -translate-y-1/2 z-20 transition-opacity"
          style={{ opacity: controlsVisible ? 0.95 : 0.25 }}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Bottom page indicator */}
      <footer
        className={`fixed bottom-0 inset-x-0 z-30 transition-all duration-200 ${
          controlsVisible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-full pointer-events-none'
        }`}
      >
        <div className="bg-card/95 backdrop-blur border-t border-border px-4 py-2.5 flex items-center justify-center gap-4 text-sm text-text">
          <button
            type="button"
            onClick={() => adapterRef.current?.flipPrev()}
            aria-label="Halaman sebelumnya"
            className="p-2 rounded-xl hover:bg-bg"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-medium tabular-nums">
            Hal. {currentPage} / {pdfDoc.numPages}
          </span>
          <button
            type="button"
            onClick={() => adapterRef.current?.flipNext()}
            aria-label="Halaman berikutnya"
            className="p-2 rounded-xl hover:bg-bg"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {zoom !== 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset zoom"
              className="p-2 rounded-xl hover:bg-bg text-text-secondary"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </footer>

      <DrawingCanvasModal
        open={canvasOpen}
        onClose={() => setCanvasOpen(false)}
        onSave={handleSaveCanvasInsert}
      />

      <Dialog
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false);
          setSearchResults(null);
        }}
        title="Cari / lompat halaman"
      >
        <form onSubmit={handleJumpOrSearch} className="space-y-4">
          <div>
            <label
              htmlFor="reader-search-input"
              className="block text-sm font-medium mb-1.5"
            >
              Nomor halaman (1–{pdfDoc.numPages}) atau kata kunci
            </label>
            <div className="flex gap-2">
              <input
                id="reader-search-input"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Contoh: 5 atau bayangan"
                autoComplete="off"
                className="flex-1 rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm text-text"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-accent text-accent-text text-sm font-semibold"
              >
                Cari
              </button>
            </div>
          </div>

          {searchResults !== null && (
            <div className="max-h-60 overflow-y-auto space-y-2 border-t border-border pt-3">
              {searchResults.length === 0 ? (
                <p className="text-sm text-text-secondary text-center py-3">
                  Tidak ditemukan
                </p>
              ) : (
                searchResults.map((match) => (
                  <button
                    key={match.pageNumber}
                    type="button"
                    onClick={() => {
                      adapterRef.current?.flipToPage(match.pageNumber);
                      setCurrentPage(match.pageNumber);
                      setSearchOpen(false);
                      setSearchResults(null);
                    }}
                    className="w-full text-left rounded-xl bg-bg hover:border-accent border border-border p-3 transition-colors"
                  >
                    <div className="text-xs font-semibold text-accent">
                      Halaman {match.pageNumber}
                    </div>
                    <div className="text-xs text-text-secondary mt-1 line-clamp-2">
                      {match.snippet}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </form>
      </Dialog>

      <Dialog
        open={vaultPromptOpen}
        onClose={() => {
          setVaultPromptOpen(false);
          setPendingVaultSecret(null);
        }}
        title="Buka ruang privasi?"
      >
        <div className="flex justify-end gap-2 mt-2">
          <button
            type="button"
            onClick={() => {
              setVaultPromptOpen(false);
              setPendingVaultSecret(null);
            }}
            className="px-4 py-2 rounded-xl border border-border text-sm font-medium hover:bg-bg"
          >
            Tidak
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmOpenVault()}
            className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
          >
            Ya
          </button>
        </div>
      </Dialog>
    </div>
  );
}
