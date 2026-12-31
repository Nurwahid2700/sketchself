import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HardDrive,
  Monitor,
  Moon,
  ShieldAlert,
  Sun,
  Upload,
} from 'lucide-react';
import { useTheme } from '@/app/providers/ThemeProvider';
import {
  buildBackupFileName,
  exportBackupZip,
  parseAndValidateBackupZip,
  restoreBackupFromSummary,
  type BackupValidationSummary,
  type RestoreStrategy,
} from '@/backup/backupService';
import {
  getStorageBreakdown,
  type StorageBreakdown,
} from '@/features/settings/storageStats';
import { getSettings, updateSettings } from '@/db/repositories/settingsRepository';
import { formatBytes } from '@/lib/format';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/feedback/Toast';
import type { ThemeMode } from '@/types/models';

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [pendingRestore, setPendingRestore] =
    useState<BackupValidationSummary | null>(null);
  const [restoreStrategy, setRestoreStrategy] =
    useState<RestoreStrategy>('replace');
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);

  const [storageInfo, setStorageInfo] = useState<StorageBreakdown>({
    booksBytes: 0,
    insertsBytes: 0,
    vaultBytes: 0,
    otherBytes: 0,
    sketchShelfTotalBytes: 0,
    originUsageBytes: null,
    originQuotaBytes: null,
    persisted: null,
    supported: typeof navigator !== 'undefined' && 'storage' in navigator,
  } as unknown as StorageBreakdown);

  const refreshStorageInfo = useCallback(async () => {
    const [breakdown, settings] = await Promise.all([
      getStorageBreakdown(),
      getSettings(),
    ]);
    setStorageInfo(breakdown);
    setLastBackupAt(settings.lastBackupAt ?? null);
  }, []);

  useEffect(() => {
    void refreshStorageInfo();
  }, [refreshStorageInfo]);

  const handleRequestPersistence = async () => {
    if (!navigator.storage?.persist) {
      showToast('Browser ini belum mendukung permintaan Persistent Storage.', 'info');
      return;
    }
    try {
      const granted = await navigator.storage.persist();
      await updateSettings({ storagePersistenceRequested: true });
      await refreshStorageInfo();
      if (granted) {
        showToast('Penyimpanan persisten diaktifkan oleh browser.', 'success');
      } else {
        showToast(
          'Browser belum memberikan status persisten penuh. Tetap lakukan backup berkala.',
          'info'
        );
      }
    } catch {
      showToast('Gagal meminta status penyimpanan persisten.', 'error');
    }
  };

  const handleExportBackup = async () => {
    setIsExporting(true);
    try {
      const blob = await exportBackupZip();
      await updateSettings({ lastBackupAt: Date.now() });
      await refreshStorageInfo();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildBackupFileName();
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('File cadangan berhasil dibuat.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal membuat file cadangan.',
        'error'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelectRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const summary = await parseAndValidateBackupZip(file);
      setPendingRestore(summary);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'File cadangan tidak valid.',
        'error'
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setIsRestoring(true);
    try {
      await restoreBackupFromSummary(pendingRestore, restoreStrategy);
      setPendingRestore(null);
      await refreshStorageInfo();
      showToast(
        'Data berhasil dipulihkan. Muat ulang halaman untuk menerapkan seluruh perubahan.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal memulihkan data cadangan.',
        'error'
      );
    } finally {
      setIsRestoring(false);
    }
  };

  const usagePercent =
    storageInfo.originUsageBytes !== null &&
    storageInfo.originQuotaBytes !== null &&
    storageInfo.originQuotaBytes > 0
      ? Math.min(
          100,
          Math.round(
            (storageInfo.originUsageBytes / storageInfo.originQuotaBytes) * 100
          )
        )
      : null;

  const themeOptions: Array<{
    value: ThemeMode;
    label: string;
    icon: typeof Sun;
  }> = [
    { value: 'light', label: 'Terang', icon: Sun },
    { value: 'dark', label: 'Gelap', icon: Moon },
    { value: 'system', label: 'Sistem', icon: Monitor },
  ];

  return (
    <div className="space-y-6 max-w-2xl">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Pengaturan</h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Tampilan, penyimpanan lokal, dan cadangan data SketchShelf
        </p>
      </header>

      {/* Theme */}
      <section className="rounded-card bg-card border border-border p-5 shadow-soft space-y-3">
        <h2 className="font-semibold text-base">Tema Tampilan</h2>
        <div className="grid grid-cols-3 gap-2.5">
          {themeOptions.map(({ value, label, icon: Icon }) => {
            const active = theme === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => void setTheme(value)}
                aria-pressed={active}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-accent text-accent-text border-accent'
                    : 'bg-bg text-text border-border hover:border-text-secondary'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Backup & Restore */}
      <section className="rounded-card bg-card border border-border p-5 shadow-soft space-y-4">
        <div>
          <h2 className="font-semibold text-base">Cadangan & Pemulihan</h2>
          <p className="text-xs text-text-secondary mt-1 leading-relaxed">
            Ekspor seluruh buku PDF, progres baca, selipan visual, palet warna,
            dan data terenkripsi ke satu file ZIP. Data privat tetap dalam bentuk
            terenkripsi dan membutuhkan password yang sama saat dipulihkan.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-xl bg-accent text-accent-text px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{isExporting ? 'Membuat Cadangan...' : 'Ekspor Cadangan (.zip)'}</span>
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".zip,application/zip"
            onChange={(e) => void handleSelectRestoreFile(e)}
            className="hidden"
            aria-label="Pilih file cadangan ZIP"
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            disabled={isRestoring}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-bg px-4 py-2.5 text-sm font-semibold hover:bg-card disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            <span>Impor Cadangan</span>
          </button>
        </div>
      </section>

      {/* Local Storage & Persistence */}
      <section className="rounded-card bg-card border border-border p-5 shadow-soft space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-base flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-text-secondary" />
              <span>Penyimpanan Lokal Perangkat</span>
            </h2>
            <p className="text-xs text-text-secondary mt-1 leading-relaxed">
              Seluruh data disimpan di browser perangkat ini. Browser tetap dapat
              menghapus data lokal apabila ruang perangkat hampir penuh atau data
              situs dibersihkan.
            </p>
          </div>
        </div>

        {storageInfo.storageApiSupported &&
        storageInfo.originUsageBytes !== null &&
        storageInfo.originQuotaBytes !== null ? (
          <div className="space-y-2 rounded-xl bg-bg border border-border p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">
                Total Origin (Estimasi Browser)
              </span>
              <span className="font-semibold">
                {formatBytes(storageInfo.originUsageBytes)} /{' '}
                {formatBytes(storageInfo.originQuotaBytes)}
                {usagePercent !== null ? ` (${usagePercent}%)` : ''}
              </span>
            </div>
            {usagePercent !== null && (
              <div className="h-2 w-full rounded-full bg-card overflow-hidden border border-border">
                <div
                  className={`h-full transition-all ${
                    usagePercent >= 80 ? 'bg-accent' : 'bg-accent-secondary'
                  }`}
                  style={{ width: `${usagePercent}%` }}
                />
              </div>
            )}
            {usagePercent !== null && usagePercent >= 80 && (
              <p className="text-accent flex items-center gap-1.5 pt-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Kapasitas penyimpanan mendekati batas. Buat cadangan sekarang.
                </span>
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-text-secondary rounded-xl bg-bg border border-border p-3">
            Browser ini tidak mendukung estimasi kuota penyimpanan (`StorageManager API`).
          </p>
        )}

        <div className="rounded-xl bg-bg border border-border p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between font-semibold text-text pb-1 border-b border-border">
            <span>Rincian Data SketchShelf</span>
            <span>{formatBytes(storageInfo.sketchShelfTotalBytes)}</span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Buku PDF & sampul</span>
            <span className="text-text font-medium">
              {formatBytes(storageInfo.booksBytes)}
            </span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Selipan & catatan visual</span>
            <span className="text-text font-medium">
              {formatBytes(storageInfo.insertsBytes)}
            </span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Ruang Privat (terenkripsi)</span>
            <span className="text-text font-medium">
              {formatBytes(storageInfo.vaultBytes)}
            </span>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <span>Indeks teks & palet warna</span>
            <span className="text-text font-medium">
              {formatBytes(storageInfo.otherBytes)}
            </span>
          </div>
          <p className="text-[11px] text-text-secondary pt-1">
            Catatan: Kuota browser bersifat estimasi dan tidak dijamin permanen.
            Selalu simpan salinan cadangan `.zip` secara berkala.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-text-secondary">
            Cadangan terakhir:{' '}
            <span className="font-medium text-text">
              {lastBackupAt
                ? new Date(lastBackupAt).toLocaleString('id-ID')
                : 'Belum pernah dicatat'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-text-secondary">
            {storageInfo.persisted ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-accent-secondary shrink-0" />
                <span>Status Persistent Storage: Aktif</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4 text-text-secondary shrink-0" />
                <span>
                  Status Persistent Storage:{' '}
                  {storageInfo.persisted === false ? 'Belum aktif' : 'Tidak tersedia'}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleRequestPersistence()}
            className="rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-medium hover:bg-card"
          >
            Minta Persistent Storage
          </button>
        </div>
      </section>

      {/* Restore Confirmation Dialog */}
      <Dialog
        open={pendingRestore !== null}
        onClose={() => setPendingRestore(null)}
        title="Konfirmasi Pemulihan Cadangan"
      >
        {pendingRestore && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-bg border border-border p-3 text-xs space-y-1">
              <div>Buku: <strong>{pendingRestore.manifest.counts.books}</strong></div>
              <div>Selipan visual: <strong>{pendingRestore.manifest.counts.inserts}</strong></div>
              <div>Palet warna: <strong>{pendingRestore.manifest.counts.palettes}</strong></div>
              <div>Item terenkripsi: <strong>{pendingRestore.manifest.counts.vaultItems}</strong></div>
            </div>

            <div className="space-y-2">
              <div className="font-medium text-xs text-text-secondary">
                Pilih strategi pemulihan:
              </div>
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-border bg-bg cursor-pointer">
                <input
                  type="radio"
                  name="restore-strategy"
                  checked={restoreStrategy === 'replace'}
                  onChange={() => setRestoreStrategy('replace')}
                  className="mt-0.5 accent-[var(--color-accent)]"
                />
                <span className="text-xs">
                  <strong className="block text-text">Ganti seluruh data saat ini</strong>
                  <span className="text-text-secondary">
                    Menghapus data lama dan menggantinya dengan isi cadangan.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-border bg-bg cursor-pointer">
                <input
                  type="radio"
                  name="restore-strategy"
                  checked={restoreStrategy === 'merge'}
                  onChange={() => setRestoreStrategy('merge')}
                  className="mt-0.5 accent-[var(--color-accent)]"
                />
                <span className="text-xs">
                  <strong className="block text-text">Gabungkan dengan data saat ini</strong>
                  <span className="text-text-secondary">
                    Menambahkan dan memperbarui item tanpa menghapus data yang ada.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-4 py-2 rounded-xl border border-border text-sm font-medium"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => void handleConfirmRestore()}
                className="px-4 py-2 rounded-xl bg-accent text-accent-text text-sm font-semibold disabled:opacity-60"
              >
                {isRestoring ? 'Memulihkan...' : 'Pulihkan Data'}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
