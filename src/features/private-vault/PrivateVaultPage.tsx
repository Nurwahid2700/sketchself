import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  File as FileIcon,
  Folder,
  FolderInput,
  FolderPlus,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { vaultSession } from '@/crypto/vault-session';
import {
  createEncryptedVaultFolder,
  decryptVaultItemBlob,
  deleteVaultFolder,
  deleteVaultFolderWithContents,
  deleteVaultItemsById,
  listDecryptedVaultFolders,
  listDecryptedVaultItems,
  moveVaultItemsToFolder,
  renameEncryptedVaultFolder,
  renameEncryptedVaultItem,
  uploadEncryptedVaultFile,
} from '@/features/private-vault/vaultService';
import {
  UploadManagerPanel,
  type UploadTaskItem,
} from '@/features/private-vault/UploadManagerPanel';
import { useIdleLock } from '@/hooks/useIdleLock';
import { createUuid, formatBytes, formatDateId } from '@/lib/format';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/feedback/Toast';
import type {
  DecryptedVaultFolder,
  DecryptedVaultItem,
  DecryptedVaultItemMetadata,
} from '@/types/models';

function preloadViewerImage(url: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    const finish = () => resolve();
    image.onload = finish;
    image.onerror = finish;
    image.src = url;
    if (typeof image.decode === 'function') {
      void image.decode().then(finish, finish);
    } else if (image.complete) {
      finish();
    }
  });
}

export function PrivateVaultPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [unlocked, setUnlocked] = useState(() => vaultSession.isUnlocked());
  const [folders, setFolders] = useState<DecryptedVaultFolder[]>([]);
  const [items, setItems] = useState<DecryptedVaultItem[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Upload manager state
  const [uploadTasks, setUploadTasks] = useState<UploadTaskItem[]>([]);
  const isUploadingRef = useRef(false);

  // Multi-select
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Exit confirmation dialog (intercepts back navigation & hardware Back)
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const allowNavigationRef = useRef(false);

  // Folder dialogs
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [editingFolder, setEditingFolder] = useState<DecryptedVaultFolder | null>(null);
  const [deleteFolderTarget, setDeleteFolderTarget] =
    useState<DecryptedVaultFolder | null>(null);
  const [deleteFolderCascadeConfirm, setDeleteFolderCascadeConfirm] = useState(false);

  // Item dialogs
  const [renameItemTarget, setRenameItemTarget] = useState<DecryptedVaultItem | null>(null);
  const [renameItemInput, setRenameItemInput] = useState('');
  const [deleteItemsTarget, setDeleteItemsTarget] = useState<string[] | null>(null);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string | null>(null);

  // Fullscreen Viewer with smooth CSS transitions & decoded image cache
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [viewerBlobUrl, setViewerBlobUrl] = useState<string | null>(null);
  const [viewerMeta, setViewerMeta] = useState<DecryptedVaultItemMetadata | null>(null);
  const [viewerZoom, setViewerZoom] = useState(1);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerSlideKey, setViewerSlideKey] = useState(0);
  const [viewerPreviousUrl, setViewerPreviousUrl] = useState<string | null>(null);
  const [viewerPhotoTransitioning, setViewerPhotoTransitioning] = useState(false);

  const itemsRef = useRef<DecryptedVaultItem[]>([]);
  itemsRef.current = items;
  const viewerCacheRef = useRef(new Map<string, { url: string; metadata: DecryptedVaultItemMetadata }>());
  const viewerProtectedUrlsRef = useRef(new Set<string>());
  viewerProtectedUrlsRef.current = new Set(
    [viewerBlobUrl, viewerPreviousUrl].filter((url): url is string => url !== null)
  );
  const viewerRequestRef = useRef(0);
  const viewerTransitionTimerRef = useRef<number | null>(null);
  const viewerTransitionFrameRef = useRef<number | null>(null);
  const loadSeqRef = useRef(0);
  const lifecycleRef = useRef(0);
  const currentFolderIdRef = useRef<string | null>(currentFolderId);
  currentFolderIdRef.current = currentFolderId;

  const revokeAllUrls = useCallback(() => {
    if (viewerTransitionTimerRef.current !== null) {
      window.clearTimeout(viewerTransitionTimerRef.current);
      viewerTransitionTimerRef.current = null;
    }
    if (viewerTransitionFrameRef.current !== null) {
      window.cancelAnimationFrame(viewerTransitionFrameRef.current);
      viewerTransitionFrameRef.current = null;
    }
    for (const item of itemsRef.current) {
      if (item.thumbnailUrl) {
        URL.revokeObjectURL(item.thumbnailUrl);
      }
    }
    for (const entry of viewerCacheRef.current.values()) {
      URL.revokeObjectURL(entry.url);
    }
    viewerCacheRef.current.clear();
  }, []);

  const handleLockAndClear = useCallback(
    (redirectHome = false) => {
      revokeAllUrls();
      setFolders([]);
      setItems([]);
      setSelectedIds([]);
      setSelectMode(false);
      setViewerIndex(null);
      setViewerBlobUrl(null);
      setViewerMeta(null);
      setViewerVisible(false);
      setViewerPreviousUrl(null);
      setViewerPhotoTransitioning(false);
      setExitConfirmOpen(false);
      vaultSession.lock();
      setUnlocked(false);
      if (redirectHome) {
        allowNavigationRef.current = true;
        navigate('/', { replace: true });
      }
    },
    [navigate, revokeAllUrls]
  );

  // Intercept browser / Android hardware Back button while Vault is unlocked
  useEffect(() => {
    if (!unlocked) return;

    if (window.history.state?.vaultGuard !== true) {
      window.history.pushState({ vaultGuard: true }, '');
    }
    const handlePopState = () => {
      if (allowNavigationRef.current) return;
      // Re-push guard state so page stays in Vault while confirmation dialog is open
      window.history.pushState({ vaultGuard: true }, '');
      setExitConfirmOpen(true);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [unlocked]);

  // Lock on unmount or session lock event
  useEffect(() => {
    const lifecycle = ++lifecycleRef.current;
    const unsub = vaultSession.subscribeLock(() => {
      revokeAllUrls();
      setFolders([]);
      setItems([]);
      setViewerIndex(null);
      setViewerBlobUrl(null);
      setViewerMeta(null);
      setViewerVisible(false);
      setViewerPreviousUrl(null);
      setViewerPhotoTransitioning(false);
      setUnlocked(false);
    });
    return () => {
      unsub();
      loadSeqRef.current += 1;
      revokeAllUrls();
      // StrictMode remounts effects in development; only lock if the component truly unmounted.
      queueMicrotask(() => {
        // The ref distinguishes the StrictMode cleanup from a real route unmount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        if (lifecycleRef.current === lifecycle) {
          vaultSession.lock();
        }
      });
    };
  }, [revokeAllUrls]);

  // Idle 2-minute + visibilitychange + pagehide auto-lock
  useIdleLock(unlocked, () => handleLockAndClear(false));

  // Race-condition-safe gallery loader using monotonic sequence counter
  const loadVaultContents = useCallback(
    async (targetFolderId: string | null = currentFolderIdRef.current) => {
      const dek = vaultSession.getDek();
      if (!dek) {
        setUnlocked(false);
        return;
      }
      const seq = ++loadSeqRef.current;
      setIsLoading(true);
      try {
        const [loadedFolders, loadedItems] = await Promise.all([
          listDecryptedVaultFolders(dek),
          listDecryptedVaultItems(targetFolderId, dek),
        ]);
        // Discard stale responses if user switched folders rapidly
        if (seq !== loadSeqRef.current || targetFolderId !== currentFolderIdRef.current) {
          for (const it of loadedItems) {
            if (it.thumbnailUrl) URL.revokeObjectURL(it.thumbnailUrl);
          }
          return;
        }
        revokeAllUrls();
        setFolders(loadedFolders);
        setItems(loadedItems);
      } catch {
        if (seq === loadSeqRef.current) {
          showToast('Gagal mendekripsi data ruang privat.', 'error');
        }
      } finally {
        if (seq === loadSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [revokeAllUrls, showToast]
  );

  useEffect(() => {
    if (unlocked) {
      void loadVaultContents(currentFolderId);
    }
  }, [unlocked, currentFolderId, loadVaultContents]);

  const childFolders = useMemo(
    () => folders.filter((f) => f.parentId === currentFolderId),
    [folders, currentFolderId]
  );

  const currentFolder = useMemo(
    () => folders.find((f) => f.id === currentFolderId) ?? null,
    [folders, currentFolderId]
  );

  const runSingleUploadTask = useCallback(
    async (task: UploadTaskItem, dek: CryptoKey): Promise<boolean> => {
      const updateTask = (patch: Partial<UploadTaskItem>) => {
        setUploadTasks((prev) =>
          prev.map((t) => (t.id === task.id ? { ...t, ...patch } : t))
        );
      };

      try {
        await uploadEncryptedVaultFile(
          task.file,
          task.file.name,
          task.targetFolderId,
          dek,
          undefined,
          {
            signal: task.controller.signal,
            onStage: (stage, progress) => updateTask({ stage, progress }),
          }
        );
        updateTask({ stage: 'completed', progress: 100, error: null });
        return true;
      } catch (err) {
        const isAbort =
          err instanceof DOMException && err.name === 'AbortError';
        if (isAbort) {
          updateTask({ stage: 'cancelled', error: null });
        } else {
          updateTask({
            stage: 'failed',
            error:
              err instanceof Error
                ? err.message
                : `Gagal mengenkripsi ${task.file.name}.`,
          });
        }
        return false;
      }
    },
    []
  );

  const handleUploadFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const dek = vaultSession.getDek();
    if (!dek || files.length === 0) return;
    if (isUploadingRef.current) {
      showToast('Proses upload sebelumnya masih berjalan.', 'info');
      return;
    }

    // Lock target folder ID at upload start so folder never drifts
    const pinnedFolderId = currentFolderId;
    const newTasks: UploadTaskItem[] = files.map((file) => ({
      id: createUuid(),
      file,
      targetFolderId: pinnedFolderId,
      stage: 'waiting',
      progress: 0,
      error: null,
      controller: new AbortController(),
    }));

    setUploadTasks((prev) => [...newTasks, ...prev]);
    isUploadingRef.current = true;
    let successCount = 0;

    try {
      for (const task of newTasks) {
        if (task.controller.signal.aborted) continue;
        const ok = await runSingleUploadTask(task, dek);
        if (ok) successCount += 1;
      }
    } finally {
      isUploadingRef.current = false;
    }

    if (successCount > 0) {
      showToast(`${successCount} file terenkripsi disimpan.`, 'success');
      if (currentFolderIdRef.current === pinnedFolderId) {
        await loadVaultContents(pinnedFolderId);
      }
    }
  };

  const handleCancelUpload = (taskId: string) => {
    setUploadTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        t.controller.abort();
        return { ...t, stage: 'cancelled' };
      })
    );
  };

  const handleRetryUpload = async (taskId: string) => {
    const dek = vaultSession.getDek();
    const target = uploadTasks.find((t) => t.id === taskId);
    if (!dek || !target) return;

    const refreshedTask: UploadTaskItem = {
      ...target,
      stage: 'waiting',
      progress: 0,
      error: null,
      controller: new AbortController(),
    };
    setUploadTasks((prev) =>
      prev.map((t) => (t.id === taskId ? refreshedTask : t))
    );
    const ok = await runSingleUploadTask(refreshedTask, dek);
    if (ok && currentFolderIdRef.current === refreshedTask.targetFolderId) {
      await loadVaultContents(refreshedTask.targetFolderId);
    }
  };

  const openViewerAt = useCallback(
    async (index: number) => {
      const target = items[index];
      const dek = vaultSession.getDek();
      if (!target || !dek) return;

      const requestId = ++viewerRequestRef.current;

      try {
        let cached = viewerCacheRef.current.get(target.id);
        if (!cached) {
          const { blob, metadata } = await decryptVaultItemBlob(target.id, dek);
          if (requestId !== viewerRequestRef.current || !vaultSession.isUnlocked()) return;
          const url = URL.createObjectURL(blob);
          if (viewerCacheRef.current.size >= 8) {
            const evictionCandidate = Array.from(viewerCacheRef.current.entries()).find(
              ([, entry]) => !viewerProtectedUrlsRef.current.has(entry.url)
            );
            if (evictionCandidate) {
              const [oldestId, oldEntry] = evictionCandidate;
              URL.revokeObjectURL(oldEntry.url);
              viewerCacheRef.current.delete(oldestId);
            }
          }
          cached = { url, metadata };
          viewerCacheRef.current.set(target.id, cached);
        }

        if (cached.metadata.mimeType.startsWith('image/')) {
          await preloadViewerImage(cached.url);
        }
        if (requestId !== viewerRequestRef.current || !vaultSession.isUnlocked()) return;

        viewerCacheRef.current.delete(target.id);
        viewerCacheRef.current.set(target.id, cached);
        const previousUrl =
          viewerMeta?.mimeType.startsWith('image/') &&
          cached.metadata.mimeType.startsWith('image/') &&
          viewerBlobUrl !== cached.url
            ? viewerBlobUrl
            : null;
        if (viewerTransitionTimerRef.current !== null) {
          window.clearTimeout(viewerTransitionTimerRef.current);
        }
        if (viewerTransitionFrameRef.current !== null) {
          window.cancelAnimationFrame(viewerTransitionFrameRef.current);
          viewerTransitionFrameRef.current = null;
        }
        setViewerPreviousUrl(previousUrl);
        setViewerPhotoTransitioning(false);
        setViewerBlobUrl(cached.metadata.mimeType.startsWith('image/') ? cached.url : null);
        setViewerMeta(cached.metadata);
        setViewerZoom(1);
        setViewerIndex(index);
        setViewerSlideKey((k) => k + 1);
        if (previousUrl) {
          viewerTransitionFrameRef.current = window.requestAnimationFrame(() => {
            viewerTransitionFrameRef.current = window.requestAnimationFrame(() => {
              viewerTransitionFrameRef.current = null;
              setViewerPhotoTransitioning(true);
              viewerTransitionTimerRef.current = window.setTimeout(() => {
                viewerTransitionTimerRef.current = null;
                setViewerPreviousUrl(null);
                setViewerPhotoTransitioning(false);
              }, 180);
            });
          });
        }
        requestAnimationFrame(() => setViewerVisible(true));
      } catch {
        showToast('Gagal membuka item terenkripsi.', 'error');
      }
    },
    [items, showToast, viewerBlobUrl, viewerMeta]
  );

  const closeViewer = useCallback(() => {
    viewerRequestRef.current += 1;
    if (viewerTransitionTimerRef.current !== null) {
      window.clearTimeout(viewerTransitionTimerRef.current);
      viewerTransitionTimerRef.current = null;
    }
    if (viewerTransitionFrameRef.current !== null) {
      window.cancelAnimationFrame(viewerTransitionFrameRef.current);
      viewerTransitionFrameRef.current = null;
    }
    setViewerVisible(false);
    setViewerPreviousUrl(null);
    setViewerPhotoTransitioning(false);
    window.setTimeout(() => {
      setViewerBlobUrl(null);
      setViewerMeta(null);
      setViewerIndex(null);
    }, 180);
  }, []);

  const handleDownloadItem = async (item: DecryptedVaultItem) => {
    const dek = vaultSession.getDek();
    if (!dek) return;
    try {
      const { blob, metadata } = await decryptVaultItemBlob(item.id, dek);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = metadata.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      showToast('Gagal mengunduh file.', 'error');
    }
  };

  const handleSaveFolder = async () => {
    const dek = vaultSession.getDek();
    if (!dek) return;
    try {
      if (editingFolder) {
        await renameEncryptedVaultFolder(editingFolder, folderNameInput, dek);
        showToast('Nama folder diperbarui.', 'success');
      } else {
        await createEncryptedVaultFolder(folderNameInput, currentFolderId, dek);
        showToast('Folder dibuat.', 'success');
      }
      setFolderDialogOpen(false);
      setEditingFolder(null);
      setFolderNameInput('');
      await loadVaultContents(currentFolderId);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menyimpan folder.',
        'error'
      );
    }
  };

  const handleMoveFolderContentsAndDelete = async () => {
    if (!deleteFolderTarget) return;
    try {
      await deleteVaultFolder(deleteFolderTarget.id);
      const targetParentId = deleteFolderTarget.parentId;
      if (currentFolderId === deleteFolderTarget.id) {
        setCurrentFolderId(targetParentId);
      }
      setDeleteFolderTarget(null);
      setDeleteFolderCascadeConfirm(false);
      showToast('Folder dihapus dan isinya dipindahkan ke folder sebelumnya.', 'success');
      await loadVaultContents(
        currentFolderId === deleteFolderTarget.id
          ? targetParentId
          : currentFolderIdRef.current
      );
    } catch {
      showToast('Gagal menghapus folder. Data tetap aman.', 'error');
    }
  };

  const handleDeleteFolderPermanentCascade = async () => {
    if (!deleteFolderTarget) return;
    try {
      const res = await deleteVaultFolderWithContents(deleteFolderTarget.id);
      const targetParentId = deleteFolderTarget.parentId;
      if (currentFolderId === deleteFolderTarget.id) {
        setCurrentFolderId(targetParentId);
      }
      setDeleteFolderTarget(null);
      setDeleteFolderCascadeConfirm(false);
      showToast(
        `Folder dan ${res.deletedItems} item di dalamnya dihapus permanen.`,
        'success'
      );
      await loadVaultContents(
        currentFolderId === deleteFolderTarget.id
          ? targetParentId
          : currentFolderIdRef.current
      );
    } catch {
      showToast('Gagal menghapus folder beserta isinya. Data tetap aman.', 'error');
    }
  };

  const handleConfirmRenameItem = async () => {
    const dek = vaultSession.getDek();
    if (!dek || !renameItemTarget) return;
    try {
      await renameEncryptedVaultItem(renameItemTarget.id, renameItemInput, dek);
      setRenameItemTarget(null);
      setRenameItemInput('');
      showToast('Nama item diperbarui.', 'success');
      await loadVaultContents(currentFolderId);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengganti nama.',
        'error'
      );
    }
  };

  const handleConfirmDeleteItems = async () => {
    if (!deleteItemsTarget || deleteItemsTarget.length === 0) return;
    await deleteVaultItemsById(deleteItemsTarget);
    setDeleteItemsTarget(null);
    setSelectedIds([]);
    setSelectMode(false);
    closeViewer();
    showToast('Item dihapus permanen.', 'success');
    await loadVaultContents(currentFolderId);
  };

  const handleConfirmMoveItems = async () => {
    if (selectedIds.length === 0) return;
    await moveVaultItemsToFolder(selectedIds, moveTargetFolderId);
    setMoveDialogOpen(false);
    setSelectedIds([]);
    setSelectMode(false);
    showToast('Item berhasil dipindahkan.', 'success');
    await loadVaultContents(currentFolderId);
  };

  if (!unlocked) {
    return (
      <div className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-card bg-card border border-border p-6 shadow-soft text-center space-y-4">
          <div className="w-11 h-11 rounded-xl bg-bg border border-border mx-auto flex items-center justify-center text-text-secondary">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold">Sesi Terkunci</h1>
            <p className="text-sm text-text-secondary mt-1">
              Halaman ini terkunci secara otomatis untuk menjaga kerahasiaan data Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/', { replace: true })}
            className="w-full rounded-xl bg-accent text-accent-text py-2.5 px-4 text-sm font-semibold"
          >
            Kembali ke Rak Buku
          </button>
        </div>
      </div>
    );
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const activeViewerItem = viewerIndex !== null ? items[viewerIndex] ?? null : null;

  return (
    <div className="min-h-dvh bg-bg text-text">
      <header className="sticky top-0 z-30 bg-card/95 backdrop-blur border-b border-border px-4 sm:px-6 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (currentFolder) {
                  setCurrentFolderId(currentFolder.parentId);
                } else {
                  setExitConfirmOpen(true);
                }
              }}
              aria-label={currentFolder ? 'Naik ke folder induk' : 'Keluar dari Ruang Privasi'}
              className="p-2 rounded-xl hover:bg-bg text-text"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold truncate">
                {currentFolder ? currentFolder.name : 'Galeri Privat'}
              </h1>
              <p className="text-xs text-text-secondary">
                Terenkripsi lokal • Terkunci otomatis saat idle
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={(e) => void handleUploadFiles(e)}
              className="hidden"
              aria-label="Unggah file ke ruang privat"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent text-accent-text px-3.5 py-2 text-xs sm:text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah File</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingFolder(null);
                setFolderNameInput('');
                setFolderDialogOpen(true);
              }}
              aria-label="Folder Baru"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2 text-xs sm:text-sm font-medium hover:bg-card"
            >
              <FolderPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Folder Baru</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectMode((v) => !v);
                setSelectedIds([]);
              }}
              aria-label="Pilih item"
              aria-pressed={selectMode}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs sm:text-sm font-medium ${
                selectMode
                  ? 'bg-accent-secondary text-white border-accent-secondary'
                  : 'border-border bg-bg hover:bg-card'
              }`}
            >
              <CheckSquare className="w-4 h-4" />
              <span className="hidden sm:inline">Pilih</span>
            </button>
            <button
              type="button"
              onClick={() => setExitConfirmOpen(true)}
              aria-label="Kunci dan keluar"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2 text-xs sm:text-sm font-medium text-accent hover:bg-card"
            >
              <Lock className="w-4 h-4" />
              <span>Kunci</span>
            </button>
          </div>
        </div>
      </header>

      {selectMode && selectedIds.length > 0 && (
        <div className="bg-card border-b border-border px-4 sm:px-6 py-2.5">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <span className="text-sm font-medium">
              {selectedIds.length} item dipilih
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoveTargetFolderId(currentFolderId);
                  setMoveDialogOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-semibold"
              >
                <FolderInput className="w-3.5 h-3.5" />
                <span>Pindahkan</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteItemsTarget(selectedIds)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent text-accent-text px-3 py-1.5 text-xs font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <UploadManagerPanel
          tasks={uploadTasks}
          onCancel={handleCancelUpload}
          onRetry={(id) => void handleRetryUpload(id)}
          onClearFinished={() =>
            setUploadTasks((prev) =>
              prev.filter(
                (t) =>
                  t.stage !== 'completed' &&
                  t.stage !== 'failed' &&
                  t.stage !== 'cancelled'
              )
            )
          }
        />

        {childFolders.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Folder
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              {childFolders.map((folder) => (
                <div
                  key={folder.id}
                  className="rounded-card bg-card border border-border p-3 shadow-soft flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => setCurrentFolderId(folder.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                  >
                    <Folder className="w-5 h-5 text-accent shrink-0" />
                    <span className="text-sm font-medium truncate">
                      {folder.name}
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFolder(folder);
                        setFolderNameInput(folder.name);
                        setFolderDialogOpen(true);
                      }}
                      aria-label={`Ubah nama folder ${folder.name}`}
                      className="p-1.5 rounded-lg text-text-secondary hover:text-text hover:bg-bg"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteFolderCascadeConfirm(false);
                        setDeleteFolderTarget(folder);
                      }}
                      aria-label={`Hapus folder ${folder.name}`}
                      className="p-1.5 rounded-lg text-text-secondary hover:text-accent hover:bg-bg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3">
          {isLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="aspect-square rounded-card bg-card border border-border animate-pulse"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-card bg-card border border-border p-8 text-center shadow-soft">
              <p className="text-sm text-text-secondary">
                Belum ada file di folder ini. Gunakan tombol Tambah File untuk
                menyimpan gambar atau dokumen terenkripsi.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {items.map((item, idx) => {
                const isSelected = selectedIds.includes(item.id);
                return (
                  <article
                    key={item.id}
                    className={`rounded-card bg-card border overflow-hidden shadow-soft flex flex-col ${
                      isSelected ? 'border-accent ring-2 ring-accent/30' : 'border-border'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (selectMode) {
                          toggleSelect(item.id);
                        } else {
                          void openViewerAt(idx);
                        }
                      }}
                      className="relative aspect-square w-full bg-bg flex items-center justify-center overflow-hidden"
                    >
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.metadata.name}
                          decoding="async"
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 p-4 text-text-secondary">
                          <FileIcon className="w-9 h-9" />
                          <span className="text-[11px] uppercase font-semibold">
                            {item.metadata.mimeType.split('/')[1] || 'FILE'}
                          </span>
                        </div>
                      )}

                      {selectMode && (
                        <span className="absolute top-2 right-2 p-1 rounded-lg bg-card/90 border border-border text-accent">
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </span>
                      )}
                    </button>

                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {item.metadata.name}
                        </div>
                        <div className="text-[11px] text-text-secondary">
                          {formatBytes(item.metadata.size)}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenameItemTarget(item);
                            setRenameItemInput(item.metadata.name);
                          }}
                          aria-label={`Ubah nama ${item.metadata.name}`}
                          className="p-1.5 rounded-lg text-text-secondary hover:text-text hover:bg-bg"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadItem(item)}
                          aria-label={`Unduh ${item.metadata.name}`}
                          className="p-1.5 rounded-lg text-text-secondary hover:text-text hover:bg-bg"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteItemsTarget([item.id])}
                          aria-label={`Hapus ${item.metadata.name}`}
                          className="p-1.5 rounded-lg text-text-secondary hover:text-accent hover:bg-bg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Fullscreen Viewer with GPU-friendly fade/slide transition */}
      {viewerIndex !== null && activeViewerItem && viewerMeta && (
        <div
          className={`fixed inset-0 z-50 bg-black/90 text-white flex flex-col transition-opacity duration-200 ${
            viewerVisible ? 'opacity-100' : 'opacity-0'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Penampil item privat"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/15">
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">
                {viewerMeta.name}
              </div>
              <div className="text-xs text-white/70">
                {formatBytes(viewerMeta.size)} • {formatDateId(viewerMeta.createdAt)}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setViewerZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                }
                aria-label="Perkecil"
                className="p-2 rounded-lg hover:bg-white/10"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewerZoom(1)}
                aria-label="Reset zoom"
                className="p-2 rounded-lg hover:bg-white/10"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewerZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))
                }
                aria-label="Perbesar"
                className="p-2 rounded-lg hover:bg-white/10"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadItem(activeViewerItem)}
                aria-label="Unduh file"
                className="p-2 rounded-lg hover:bg-white/10"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={closeViewer}
                aria-label="Tutup penampil"
                className="p-2 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 relative flex items-center justify-center overflow-auto p-4">
            {viewerIndex > 0 && (
              <button
                type="button"
                onClick={() => void openViewerAt(viewerIndex - 1)}
                aria-label="Item sebelumnya"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-black/60 hover:bg-black/80"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {viewerMeta.mimeType.startsWith('image/') && viewerBlobUrl ? (
              <div className="absolute inset-4 flex items-center justify-center pointer-events-none">
                {viewerPreviousUrl && (
                  <img
                    src={viewerPreviousUrl}
                    alt=""
                    aria-hidden="true"
                    decoding="async"
                    style={{ transform: `scale(${viewerZoom})` }}
                    className={`absolute max-w-full max-h-full object-contain transition-opacity duration-200 ease-in-out motion-reduce:transition-none ${
                      viewerPhotoTransitioning ? 'opacity-0' : 'opacity-100'
                    }`}
                  />
                )}
                <img
                  key={viewerSlideKey}
                  src={viewerBlobUrl}
                  alt={viewerMeta.name}
                  decoding="async"
                  style={{ transform: `scale(${viewerZoom})` }}
                  className={`absolute max-w-full max-h-full object-contain transition-opacity duration-200 ease-in-out motion-reduce:transition-none ${
                    viewerPreviousUrl && !viewerPhotoTransitioning
                      ? 'opacity-0'
                      : 'opacity-100'
                  }`}
                />
              </div>
            ) : (
              <div className="text-center space-y-3 p-6 rounded-card bg-white/10 max-w-sm">
                <FileIcon className="w-12 h-12 mx-auto" />
                <p className="text-sm font-medium">{viewerMeta.name}</p>
                <p className="text-xs text-white/70">{viewerMeta.mimeType}</p>
                <button
                  type="button"
                  onClick={() => void handleDownloadItem(activeViewerItem)}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent text-accent-text px-4 py-2 text-sm font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh File</span>
                </button>
              </div>
            )}

            {viewerIndex < items.length - 1 && (
              <button
                type="button"
                onClick={() => void openViewerAt(viewerIndex + 1)}
                aria-label="Item berikutnya"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-black/60 hover:bg-black/80"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Exit Vault Confirmation Dialog */}
      <Dialog
        open={exitConfirmOpen}
        onClose={() => setExitConfirmOpen(false)}
        title="Keluar dari Ruang Privasi?"
      >
        <p className="text-sm text-text-secondary mb-4">
          Jika Anda keluar, sesi Ruang Privasi akan langsung dikunci dan
          membutuhkan password untuk membukanya kembali.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => setExitConfirmOpen(false)}
            className="px-4 py-2 rounded-xl border border-border text-sm font-medium hover:bg-bg"
          >
            Tetap di Ruang Privasi
          </button>
          <button
            type="button"
            onClick={() => handleLockAndClear(true)}
            className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
          >
            Keluar dari Ruang Privasi
          </button>
        </div>
      </Dialog>

      {/* Create / Rename Folder Dialog */}
      <Dialog
        open={folderDialogOpen}
        onClose={() => setFolderDialogOpen(false)}
        title={editingFolder ? 'Ubah Nama Folder' : 'Folder Baru'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveFolder();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="vault-folder-name" className="block text-sm font-medium mb-1.5">
              Nama Folder
            </label>
            <input
              id="vault-folder-name"
              type="text"
              value={folderNameInput}
              onChange={(e) => setFolderNameInput(e.target.value)}
              required
              className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm text-text"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFolderDialogOpen(false)}
              className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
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

      {/* 3-Option Delete Folder Dialog */}
      <Dialog
        open={deleteFolderTarget !== null}
        onClose={() => {
          setDeleteFolderTarget(null);
          setDeleteFolderCascadeConfirm(false);
        }}
        title="Hapus Folder?"
      >
        {deleteFolderTarget && !deleteFolderCascadeConfirm ? (
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">
              Pilih bagaimana Anda ingin menangani isi di dalam folder{' '}
              <strong>{deleteFolderTarget.name}</strong>:
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleMoveFolderContentsAndDelete()}
                className="w-full text-left rounded-xl border border-border bg-bg hover:border-accent-secondary p-3 transition-colors"
              >
                <div className="text-sm font-semibold text-text">
                  Pindahkan seluruh isi ke folder sebelumnya
                </div>
                <div className="text-xs text-text-secondary mt-0.5">
                  Folder dihapus, seluruh file dan subfolder dipindahkan ke induknya.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeleteFolderCascadeConfirm(true)}
                className="w-full text-left rounded-xl border border-border bg-bg hover:border-accent p-3 transition-colors"
              >
                <div className="text-sm font-semibold text-accent">
                  Hapus permanen beserta seluruh isinya
                </div>
                <div className="text-xs text-text-secondary mt-0.5">
                  Folder, seluruh subfolder, dan seluruh file di dalamnya akan dihapus.
                </div>
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setDeleteFolderTarget(null)}
                className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
              >
                Batal
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">
              Konfirmasi akhir: seluruh file dan subfolder di dalam{' '}
              <strong>{deleteFolderTarget?.name}</strong> akan dihapus permanen
              dan tidak dapat dikembalikan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteFolderCascadeConfirm(false)}
                className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteFolderPermanentCascade()}
                className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
              >
                Ya, Hapus Permanen
              </button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Rename Item Dialog */}
      <Dialog
        open={renameItemTarget !== null}
        onClose={() => setRenameItemTarget(null)}
        title="Ubah Nama Item"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleConfirmRenameItem();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="vault-item-name" className="block text-sm font-medium mb-1.5">
              Nama File
            </label>
            <input
              id="vault-item-name"
              type="text"
              value={renameItemInput}
              onChange={(e) => setRenameItemInput(e.target.value)}
              required
              className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm text-text"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenameItemTarget(null)}
              className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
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

      {/* Delete Items Dialog */}
      <Dialog
        open={deleteItemsTarget !== null}
        onClose={() => setDeleteItemsTarget(null)}
        title="Hapus Item Privat?"
      >
        <p className="text-sm text-text-secondary mb-4">
          {deleteItemsTarget?.length ?? 0} item terpilih akan dihapus permanen
          dari ruang privat.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteItemsTarget(null)}
            className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmDeleteItems()}
            className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
          >
            Hapus Permanen
          </button>
        </div>
      </Dialog>

      {/* Move Items Dialog */}
      <Dialog
        open={moveDialogOpen}
        onClose={() => setMoveDialogOpen(false)}
        title="Pindahkan ke Folder"
      >
        <div className="space-y-4">
          <select
            aria-label="Pilih folder tujuan"
            value={moveTargetFolderId ?? ''}
            onChange={(e) => setMoveTargetFolderId(e.target.value || null)}
            className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm text-text"
          >
            <option value="">Beranda Galeri Privat (Root)</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMoveDialogOpen(false)}
              className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmMoveItems()}
              className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
            >
              Pindahkan
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
