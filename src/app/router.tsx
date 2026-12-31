import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { LibraryPage } from '@/features/library/LibraryPage';
import { PrivateVaultPage } from '@/features/private-vault/PrivateVaultPage';
import { ReaderPage } from '@/features/reader/ReaderPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

export function AppRouter() {
  return (
    <HashRouter>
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
    </HashRouter>
  );
}
