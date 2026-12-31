import { useEffect, useState } from 'react';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { ToastProvider } from '@/components/feedback/Toast';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';
import { getSettings } from '@/db/repositories/settingsRepository';
import { getVaultConfig } from '@/db/repositories/vaultRepository';
import { AppRouter } from '@/app/router';

export function App() {
  const [status, setStatus] = useState<'loading' | 'onboarding' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const [settings, vaultConfig] = await Promise.all([
          getSettings(),
          getVaultConfig(),
        ]);
        if (cancelled) return;
        if (settings.onboardingCompleted && vaultConfig) {
          setStatus('ready');
        } else {
          setStatus('onboarding');
        }
      } catch (err) {
        if (cancelled) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal membuka database lokal IndexedDB.'
        );
        setStatus('error');
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ThemeProvider>
      <ToastProvider>
        {status === 'loading' && (
          <div className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
            <p className="text-sm text-text-secondary">Memuat SketchShelf...</p>
          </div>
        )}
        {status === 'error' && (
          <div className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
            <div className="max-w-md rounded-card bg-card border border-border p-6 shadow-soft text-center space-y-2">
              <h1 className="text-lg font-bold">Penyimpanan Lokal Tidak Tersedia</h1>
              <p className="text-sm text-text-secondary">
                {errorMsg ?? 'Pastikan browser mengizinkan IndexedDB dan tidak berada di mode privat yang memblokir penyimpanan.'}
              </p>
            </div>
          </div>
        )}
        {status === 'onboarding' && (
          <OnboardingPage onComplete={() => setStatus('ready')} />
        )}
        {status === 'ready' && <AppRouter />}
      </ToastProvider>
    </ThemeProvider>
  );
}
