import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowRightLeft,
  Maximize2,
  Minimize2,
  Move,
  Trash2,
  X,
} from 'lucide-react';
import { useObjectUrl } from '@/hooks/useObjectUrl';
import { clampRatio } from '@/features/inserts/insertHelpers';
import { validatePageNumberInput } from '@/lib/validation';
import { Dialog } from '@/components/ui/Dialog';
import type { InsertItem } from '@/types/models';

interface InsertOverlayProps {
  inserts: InsertItem[];
  totalPages: number;
  containerWidth: number;
  containerHeight: number;
  onLockFlip: (locked: boolean) => void;
  onUpdateInsert: (
    id: string,
    patch: Partial<Omit<InsertItem, 'id' | 'bookId' | 'createdAt'>>
  ) => Promise<void>;
  onDeleteInsert: (id: string) => Promise<void>;
}

interface SingleInsertCardProps {
  insert: InsertItem;
  index: number;
  isOpen: boolean;
  totalPages: number;
  containerWidth: number;
  containerHeight: number;
  onToggleOpen: () => void;
  onLockFlip: (locked: boolean) => void;
  onUpdate: (
    patch: Partial<Omit<InsertItem, 'id' | 'bookId' | 'createdAt'>>
  ) => Promise<void>;
  onRequestDelete: () => void;
}

function SingleInsertItem({
  insert,
  index,
  isOpen,
  totalPages,
  containerWidth,
  containerHeight,
  onToggleOpen,
  onLockFlip,
  onUpdate,
  onRequestDelete,
}: SingleInsertCardProps) {
  const imgUrl = useObjectUrl(insert.contentBlob);
  const [localPos, setLocalPos] = useState(insert.position);
  const [localSize, setLocalSize] = useState(insert.size);
  const [movePageOpen, setMovePageOpen] = useState(false);
  const [targetPageInput, setTargetPageInput] = useState(String(insert.pageNumber));

  const dragStartRef = useRef<{
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const tabTopPercent = Math.min(82, 14 + index * 14);

  const handleStartDrag = (
    e: ReactPointerEvent<HTMLElement>,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onLockFlip(true);
    dragStartRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: localPos.x,
      origY: localPos.y,
      origW: localSize.width,
      origH: localSize.height,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    e.stopPropagation();

    const dx = (e.clientX - start.startX) / Math.max(1, containerWidth);
    const dy = (e.clientY - start.startY) / Math.max(1, containerHeight);

    if (start.mode === 'move') {
      const nextX = clampRatio(start.origX + dx, 0.02, 0.85);
      const nextY = clampRatio(start.origY + dy, 0.02, 0.85);
      setLocalPos({
        ...localPos,
        x: nextX,
        y: nextY,
        edge: nextX < 0.4 ? 'left' : 'right',
      });
    } else {
      const nextW = clampRatio(start.origW + dx, 0.16, 0.9);
      const nextH = clampRatio(start.origH + dy, 0.16, 0.9);
      setLocalSize({ width: nextW, height: nextH });
    }
  };

  const handlePointerEnd = async (e: ReactPointerEvent<HTMLElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    e.stopPropagation();
    dragStartRef.current = null;
    onLockFlip(false);

    if (start.mode === 'move') {
      await onUpdate({ position: localPos });
    } else {
      await onUpdate({ size: localSize });
    }
  };

  const adjustScale = async (delta: number) => {
    const next = {
      width: clampRatio(localSize.width + delta, 0.16, 0.9),
      height: clampRatio(localSize.height + delta, 0.16, 0.9),
    };
    setLocalSize(next);
    await onUpdate({ size: next });
  };

  const handleMovePage = async () => {
    const validPage = validatePageNumberInput(targetPageInput, totalPages);
    if (!validPage) return;
    setMovePageOpen(false);
    await onUpdate({ pageNumber: validPage });
  };

  return (
    <>
      {/* Edge paper tab indicator */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleOpen();
        }}
        aria-label={`Buka selipan ${index + 1}`}
        title={`Selipan ${index + 1}`}
        style={{ top: `${tabTopPercent}%` }}
        className={`pointer-events-auto absolute ${
          localPos.edge === 'left' ? '-left-3 rounded-l-md' : '-right-3 rounded-r-md'
        } z-20 w-7 h-10 bg-accent text-accent-text shadow-soft flex items-center justify-center text-xs font-bold transition-transform hover:scale-105`}
      >
        {index + 1}
      </button>

      {/* Pulled-out insert card */}
      {isOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${localPos.x * 100}%`,
            top: `${localPos.y * 100}%`,
            width: `${localSize.width * 100}%`,
            height: `${localSize.height * 100}%`,
            zIndex: 30 + insert.zIndex,
          }}
          className="pointer-events-auto absolute rounded-card bg-card border border-border shadow-soft-lg flex flex-col overflow-hidden"
        >
          {/* Drag header */}
          <div
            onPointerDown={(e) => handleStartDrag(e, 'move')}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => void handlePointerEnd(e)}
            onPointerCancel={(e) => void handlePointerEnd(e)}
            style={{ touchAction: 'none' }}
            className="bg-bg border-b border-border px-2 py-1 flex items-center justify-between gap-1 cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-center gap-1 text-[11px] font-medium text-text-secondary">
              <Move className="w-3 h-3" />
              <span>Selipan {index + 1}</span>
            </div>
            <div
              className="flex items-center gap-0.5"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => void adjustScale(-0.06)}
                aria-label="Perkecil selipan"
                className="p-1 rounded hover:bg-card text-text-secondary"
              >
                <Minimize2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => void adjustScale(0.06)}
                aria-label="Perbesar selipan"
                className="p-1 rounded hover:bg-card text-text-secondary"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setMovePageOpen(true)}
                aria-label="Pindahkan selipan ke halaman lain"
                className="p-1 rounded hover:bg-card text-text-secondary"
              >
                <ArrowRightLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onRequestDelete}
                aria-label="Hapus selipan"
                className="p-1 rounded hover:bg-card text-text-secondary hover:text-accent"
              >
                <Trash2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onToggleOpen}
                aria-label="Tutup selipan"
                className="p-1 rounded hover:bg-card text-text-secondary"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Image content */}
          <div className="flex-1 bg-white p-1.5 overflow-hidden flex items-center justify-center relative">
            {imgUrl && (
              <img
                src={imgUrl}
                alt={`Selipan ${index + 1}`}
                draggable={false}
                className="max-w-full max-h-full object-contain select-none"
              />
            )}
            {/* Bottom-right resize handle */}
            <div
              role="separator"
              aria-label="Ubah ukuran selipan"
              onPointerDown={(e) => handleStartDrag(e, 'resize')}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => void handlePointerEnd(e)}
              onPointerCancel={(e) => void handlePointerEnd(e)}
              style={{ touchAction: 'none' }}
              className="absolute bottom-1 right-1 w-4 h-4 rounded-sm bg-accent/80 cursor-nwse-resize"
            />
          </div>
        </div>
      )}

      <Dialog
        open={movePageOpen}
        onClose={() => setMovePageOpen(false)}
        title="Pindahkan Selipan"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleMovePage();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor={`move-page-${insert.id}`} className="block text-sm font-medium mb-1.5">
              Nomor Halaman Tujuan (1–{totalPages})
            </label>
            <input
              id={`move-page-${insert.id}`}
              type="number"
              min={1}
              max={totalPages}
              value={targetPageInput}
              onChange={(e) => setTargetPageInput(e.target.value)}
              className="w-full rounded-xl bg-bg border border-border px-3.5 py-2 text-sm text-text"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMovePageOpen(false)}
              className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
            >
              Pindahkan
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function InsertOverlay({
  inserts,
  totalPages,
  containerWidth,
  containerHeight,
  onLockFlip,
  onUpdateInsert,
  onDeleteInsert,
}: InsertOverlayProps) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<InsertItem | null>(null);

  const toggleOpen = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {inserts.map((insert, idx) => (
        <SingleInsertItem
          key={insert.id}
          insert={insert}
          index={idx}
          isOpen={openIds.has(insert.id)}
          totalPages={totalPages}
          containerWidth={containerWidth}
          containerHeight={containerHeight}
          onToggleOpen={() => toggleOpen(insert.id)}
          onLockFlip={onLockFlip}
          onUpdate={(patch) => onUpdateInsert(insert.id, patch)}
          onRequestDelete={() => setDeleteTarget(insert)}
        />
      ))}

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Selipan?"
      >
        <p className="text-sm text-text-secondary mb-4">
          Selipan catatan visual ini akan dihapus permanen dari halaman{' '}
          {deleteTarget?.pageNumber}. File PDF asli tetap tidak berubah.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              const id = deleteTarget?.id;
              setDeleteTarget(null);
              if (id) void onDeleteInsert(id);
            }}
            className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
          >
            Hapus
          </button>
        </div>
      </Dialog>
    </div>
  );
}
