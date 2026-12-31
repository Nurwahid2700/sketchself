import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Brush,
  Check,
  Eraser,
  Palette,
  Redo2,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { ColorPalettePanel } from '@/features/canvas/ColorPalettePanel';
import { Dialog } from '@/components/ui/Dialog';

interface DrawingCanvasModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (blob: Blob) => Promise<void>;
}

const MAX_HISTORY = 25;

export function DrawingCanvasModal({
  open,
  onClose,
  onSave,
}: DrawingCanvasModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const historyIndexRef = useRef(-1);

  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [color, setColor] = useState('#24221F');
  const [lineWidth, setLineWidth] = useState(4);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
  }, []);

  const pushSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const trimmed = historyRef.current.slice(0, historyIndexRef.current + 1);
    trimmed.push(snap);
    if (trimmed.length > MAX_HISTORY) {
      trimmed.shift();
    }
    historyRef.current = trimmed;
    historyIndexRef.current = trimmed.length - 1;
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 720;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    historyRef.current = [];
    historyIndexRef.current = -1;
    pushSnapshot();
  }, [open, pushSnapshot]);

  const handleUndo = () => {
    if (historyIndexRef.current <= 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    historyIndexRef.current -= 1;
    ctx.putImageData(historyRef.current[historyIndexRef.current], 0, 0);
    syncHistoryFlags();
  };

  const handleRedo = () => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    historyIndexRef.current += 1;
    ctx.putImageData(historyRef.current[historyIndexRef.current], 0, 0);
    syncHistoryFlags();
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    pushSnapshot();
    setClearConfirmOpen(false);
  };

  const getCanvasPoint = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const drawSegment = (
    from: { x: number; y: number },
    to: { x: number; y: number },
    pressure: number
  ) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const effectivePressure =
      pressure > 0 && pressure <= 1 ? 0.35 + pressure * 0.95 : 1;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = tool === 'eraser' ? '#FFFFFF' : color;
    ctx.lineWidth = Math.max(1, lineWidth * effectivePressure);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;
    const pressure = e.pointerType === 'pen' ? e.pressure : 0.7;
    drawSegment(pt, pt, pressure);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const pt = getCanvasPoint(e);
    const pressure = e.pointerType === 'pen' ? e.pressure : 0.7;
    drawSegment(lastPointRef.current, pt, pressure);
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    pushSnapshot();
  };

  const handleSaveCanvas = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsSaving(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Gagal mengekspor gambar kanvas.');
      await onSave(blob);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-bg/95 backdrop-blur flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Kanvas Catatan Visual"
    >
      {/* Top toolbar */}
      <div className="bg-card border-b border-border px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kanvas"
            className="p-2 rounded-xl hover:bg-bg text-text"
          >
            <X className="w-5 h-5" />
          </button>
          <span className="font-semibold text-sm sm:text-base">
            Kanvas Catatan
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('brush')}
            aria-label="Kuas"
            aria-pressed={tool === 'brush'}
            className={`p-2 rounded-xl border text-xs font-medium flex items-center gap-1 ${
              tool === 'brush'
                ? 'bg-accent text-accent-text border-accent'
                : 'bg-bg border-border text-text'
            }`}
          >
            <Brush className="w-4 h-4" />
            <span className="hidden sm:inline">Kuas</span>
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            aria-label="Penghapus"
            aria-pressed={tool === 'eraser'}
            className={`p-2 rounded-xl border text-xs font-medium flex items-center gap-1 ${
              tool === 'eraser'
                ? 'bg-accent text-accent-text border-accent'
                : 'bg-bg border-border text-text'
            }`}
          >
            <Eraser className="w-4 h-4" />
            <span className="hidden sm:inline">Hapus</span>
          </button>

          <button
            type="button"
            onClick={() => setPaletteOpen((v) => !v)}
            aria-label="Buka palet warna"
            className="p-2 rounded-xl border border-border bg-bg text-text flex items-center gap-1.5"
          >
            <span
              className="w-4 h-4 rounded-full border border-border"
              style={{ backgroundColor: color }}
            />
            <Palette className="w-4 h-4" />
          </button>

          <label className="flex items-center gap-1.5 px-2 text-xs text-text-secondary">
            <span>Tebal</span>
            <input
              type="range"
              min={1}
              max={32}
              value={lineWidth}
              onChange={(e) => setLineWidth(Number(e.target.value))}
              aria-label="Ketebalan kuas"
              className="w-16 sm:w-24 accent-[var(--color-accent)]"
            />
          </label>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            aria-label="Undo"
            className="p-2 rounded-xl border border-border bg-bg text-text disabled:opacity-40"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo}
            aria-label="Redo"
            className="p-2 rounded-xl border border-border bg-bg text-text disabled:opacity-40"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setClearConfirmOpen(true)}
            aria-label="Bersihkan kanvas"
            className="p-2 rounded-xl border border-border bg-bg text-text hover:text-accent"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleSaveCanvas()}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent text-accent-text px-3.5 py-2 text-xs sm:text-sm font-semibold"
          >
            <Check className="w-4 h-4" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan Selipan'}</span>
          </button>
        </div>
      </div>

      {/* Main canvas area + optional palette drawer */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden p-3 sm:p-5 gap-4 items-center justify-center">
        <div className="flex-1 w-full h-full flex items-center justify-center overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: 'none' }}
            className="max-w-full max-h-full bg-white rounded-card border border-border shadow-soft-lg cursor-crosshair"
          />
        </div>

        {paletteOpen && (
          <aside className="w-full md:w-72 max-h-[45vh] md:max-h-full overflow-y-auto rounded-card bg-card border border-border p-4 shadow-soft-lg">
            <ColorPalettePanel
              activeColor={color}
              onSelectColor={(hex) => {
                setColor(hex);
                setTool('brush');
              }}
            />
          </aside>
        )}
      </div>

      <Dialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        title="Bersihkan Kanvas?"
      >
        <p className="text-sm text-text-secondary mb-4">
          Seluruh coretan di kanvas saat ini akan dihapus.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setClearConfirmOpen(false)}
            className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold"
          >
            Bersihkan
          </button>
        </div>
      </Dialog>
    </div>
  );
}
