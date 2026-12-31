import { X, AlertCircle, CheckCircle2, Loader2, Ban, RotateCw } from 'lucide-react';
import { formatBytes } from '@/lib/format';
import { useObjectUrl } from '@/hooks/useObjectUrl';
import type { VaultUploadStage } from '@/features/private-vault/vaultService';

export interface UploadTaskItem {
  id: string;
  file: File;
  targetFolderId: string | null;
  stage: VaultUploadStage;
  progress: number;
  error: string | null;
  controller: AbortController;
}

const STAGE_LABELS: Record<VaultUploadStage, string> = {
  waiting: 'Menunggu...',
  reading: 'Membaca file...',
  processing: 'Memproses thumbnail...',
  encrypting: 'Mengenkripsi...',
  saving: 'Menyimpan...',
  completed: 'Selesai',
  failed: 'Gagal',
  cancelled: 'Dibatalkan',
};

function UploadTaskRow({
  task,
  onCancel,
  onRetry,
}: {
  task: UploadTaskItem;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
}) {
  const previewBlob = task.file.type.startsWith('image/') ? task.file : null;
  const thumbUrl = useObjectUrl(previewBlob);

  const isTerminal =
    task.stage === 'completed' ||
    task.stage === 'failed' ||
    task.stage === 'cancelled';

  return (
    <div className="flex items-center gap-3 rounded-xl bg-bg border border-border p-2.5 text-xs">
      <div className="w-10 h-10 rounded-lg bg-card border border-border overflow-hidden flex items-center justify-center shrink-0">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={task.file.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="text-[10px] font-bold uppercase text-text-secondary">
            {task.file.name.split('.').pop()?.slice(0, 4) || 'FILE'}
          </span>
        )}
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium truncate text-text">{task.file.name}</span>
          <span className="text-text-secondary shrink-0">
            {formatBytes(task.file.size)}
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-card overflow-hidden border border-border/60">
          <div
            className={`h-full transition-all duration-200 ${
              task.stage === 'failed'
                ? 'bg-accent'
                : task.stage === 'completed'
                  ? 'bg-accent-secondary'
                  : 'bg-accent'
            }`}
            style={{ width: `${task.progress}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="flex items-center gap-1 text-text-secondary">
            {task.stage === 'completed' && (
              <CheckCircle2 className="w-3.5 h-3.5 text-accent-secondary" />
            )}
            {task.stage === 'failed' && (
              <AlertCircle className="w-3.5 h-3.5 text-accent" />
            )}
            {task.stage === 'cancelled' && (
              <Ban className="w-3.5 h-3.5 text-text-secondary" />
            )}
            {!isTerminal && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
            )}
            <span>{task.error ? task.error : STAGE_LABELS[task.stage]}</span>
          </span>
          <span className="tabular-nums text-text-secondary">
            {task.progress}%
          </span>
        </div>
      </div>

      <div className="shrink-0 flex items-center gap-1">
        {!isTerminal && task.stage !== 'saving' && (
          <button
            type="button"
            onClick={() => onCancel(task.id)}
            aria-label={`Batalkan upload ${task.file.name}`}
            className="p-1.5 rounded-lg text-text-secondary hover:text-accent hover:bg-card"
            title="Batalkan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        {task.stage === 'failed' && (
          <button
            type="button"
            onClick={() => onRetry(task.id)}
            aria-label={`Coba lagi ${task.file.name}`}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text hover:bg-card"
            title="Coba lagi"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

interface UploadManagerPanelProps {
  tasks: UploadTaskItem[];
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onClearFinished: () => void;
}

export function UploadManagerPanel({
  tasks,
  onCancel,
  onRetry,
  onClearFinished,
}: UploadManagerPanelProps) {
  if (tasks.length === 0) return null;

  const hasFinished = tasks.some(
    (t) =>
      t.stage === 'completed' ||
      t.stage === 'failed' ||
      t.stage === 'cancelled'
  );

  return (
    <section
      aria-label="Manajer Upload"
      className="rounded-card bg-card border border-border p-4 shadow-soft space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
          Proses Upload ({tasks.length})
        </h2>
        {hasFinished && (
          <button
            type="button"
            onClick={onClearFinished}
            className="text-xs font-medium text-accent hover:underline"
          >
            Bersihkan selesai
          </button>
        )}
      </div>
      <div className="space-y-2 max-h-60 overflow-y-auto">
        {tasks.map((task) => (
          <UploadTaskRow
            key={task.id}
            task={task}
            onCancel={onCancel}
            onRetry={onRetry}
          />
        ))}
      </div>
    </section>
  );
}
