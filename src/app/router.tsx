import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { LibraryPage } from '@/features/library/LibraryPage';

const ReaderPage = lazy(() =>
  import('@/features/reader/ReaderPage').then((m) => ({
    default: m.ReaderPage,
  }))
);
const PrivateVaultPage = lazy(() =>
  import('@/features/private-vault/PrivateVaultPage').then((m) => ({
    default: m.PrivateVaultPage,
  }))
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  }))
);

function RouteFallback() {
  return (
    <div className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
      <p className="text-sm text-text-secondary">Memuat halaman...</p>
    </div>
  );
}

export function AppRouter() {
  return (
    <HashRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route
            path="/"
            element={
              <AppShell>
                <LibraryPage />
              </AppShell>
            }
          />
          <Route path="/read/:bookId" element={<ReaderPage />} />
          <Route path="/vault" element={<PrivateVaultPage />} />
          <Route
            path="/settings"
            element={
              <AppShell>
                <SettingsPage />
              </AppShell>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
