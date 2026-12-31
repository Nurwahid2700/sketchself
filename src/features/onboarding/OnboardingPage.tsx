import { useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowRight, Eye, EyeOff, Lock } from 'lucide-react';
import { createVaultConfigFromPassword } from '@/crypto/key-derivation';
import { saveVaultConfig } from '@/db/repositories/vaultRepository';
import { markOnboardingCompleted } from '@/db/repositories/settingsRepository';
import { ensureDummyBookExists } from '@/pdf/dummy-book';
import { validatePasswordSetup } from '@/lib/validation';
import { SketchShelfLogo } from '@/components/ui/SketchShelfLogo';

interface OnboardingPageProps {
  onComplete: () => void;
}

export function OnboardingPage({ onComplete }: OnboardingPageProps) {
  const [step, setStep] = useState<'welcome' | 'password'>('welcome');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const validation = validatePasswordSetup(password, confirmPassword);
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    setIsSubmitting(true);
    try {
      const config = await createVaultConfigFromPassword(password);
      await saveVaultConfig(config);
      await ensureDummyBookExists();
      await markOnboardingCompleted();
      setPassword('');
      setConfirmPassword('');
      onComplete();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pengaturan awal. Pastikan penyimpanan browser tersedia.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (step === 'welcome') {
    return (
      <div className="min-h-dvh bg-bg text-text flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-3xl rounded-card bg-card border border-border overflow-hidden shadow-soft-lg grid md:grid-cols-2">
          <div className="bg-bg flex items-center justify-center p-6 sm:p-8 border-b md:border-b-0 md:border-r border-border">
            <img
              src="/images/welcome-illustration.jpg"
              alt="Ilustrasi karakter seniman membawa sketchbook di studio SketchShelf"
              className="w-full max-w-[280px] aspect-square object-cover rounded-card shadow-soft"
            />
          </div>

          <div className="p-6 sm:p-8 flex flex-col justify-center space-y-5">
            <div className="flex items-center gap-3">
              <SketchShelfLogo size={42} className="shrink-0" />
              <span className="text-xs font-semibold uppercase tracking-wider text-accent-secondary">
                Digital Art Learning Workspace
              </span>
            </div>

            <div className="space-y-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
                Selamat Datang di SketchShelf
              </h1>
              <p className="text-sm text-text-secondary leading-relaxed">
                Ruang belajar digital art personal yang tenang dan offline-first.
                Baca modul PDF dengan sensasi membuka buku, selipkan catatan
                sketsa visual tanpa merusak dokumen asli, dan simpan koleksi
                Anda secara lokal di perangkat ini.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setStep('password')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-accent-text font-semibold py-3 px-5 text-sm hover:opacity-95 transition-opacity"
            >
              <span>Mulai Sekarang</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-bg text-text flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-card bg-card border border-border p-6 sm:p-8 shadow-soft">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-accent text-accent-text flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold leading-tight">
              Amankan Ruang Kerja Lokal
            </h1>
            <p className="text-xs text-text-secondary mt-0.5">
              Langkah awal sebelum membuka rak buku
            </p>
          </div>
        </div>

        <p className="text-sm text-text-secondary leading-relaxed mb-5">
          Buat password lokal untuk mengamankan ruang kerja Anda. Seluruh data
          disimpan di perangkat ini tanpa akun atau server eksternal.
        </p>

        <div className="rounded-xl bg-bg border border-border p-3.5 mb-5 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <p className="text-xs text-text-secondary leading-relaxed">
            <strong className="text-text font-semibold">Penting:</strong>{' '}
            Password yang terlupa tidak dapat dipulihkan dan data terenkripsi
            tidak dapat dibuka tanpa password tersebut.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="onboarding-password"
              className="block text-sm font-medium mb-1.5"
            >
              Password (minimal 6 karakter)
            </label>
            <div className="relative">
              <input
                id="onboarding-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                minLength={6}
                placeholder="Masukkan password"
                className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 pr-11 text-sm text-text placeholder:text-text-secondary/60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? 'Sembunyikan password' : 'Tampilkan password'
                }
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-text-secondary hover:text-text"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="onboarding-confirm"
              className="block text-sm font-medium mb-1.5"
            >
              Konfirmasi Password
            </label>
            <div className="relative">
              <input
                id="onboarding-confirm"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
                minLength={6}
                placeholder="Ulangi password"
                className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 pr-11 text-sm text-text placeholder:text-text-secondary/60"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={
                  showConfirm
                    ? 'Sembunyikan konfirmasi password'
                    : 'Tampilkan konfirmasi password'
                }
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-text-secondary hover:text-text"
              >
                {showConfirm ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-accent font-medium">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-accent text-accent-text font-semibold py-2.5 px-4 text-sm hover:opacity-95 disabled:opacity-60 transition-opacity"
          >
            {isSubmitting ? 'Menyiapkan Ruang Belajar...' : 'Mulai Gunakan SketchShelf'}
          </button>
        </form>
      </div>
    </div>
  );
}
