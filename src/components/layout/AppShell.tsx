import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { BookOpen, Settings, WifiOff } from 'lucide-react';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
      isActive
        ? 'bg-accent text-accent-text'
        : 'text-text-secondary hover:text-text hover:bg-bg'
    }`;

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center justify-center gap-1 py-2 px-4 text-xs font-medium min-h-[48px] transition-colors ${
      isActive ? 'text-accent' : 'text-text-secondary hover:text-text'
    }`;

  return (
    <div className="min-h-dvh bg-bg text-text flex flex-col md:flex-row">
      {/* Desktop light sidebar */}
      <aside className="hidden md:flex md:w-56 md:flex-col md:shrink-0 border-r border-border bg-card/60 p-4">
        <div className="flex items-center gap-2.5 px-2 py-2 mb-6">
          <div className="w-8 h-8 rounded-lg bg-accent text-accent-text flex items-center justify-center font-bold text-sm">
            S
          </div>
          <div>
            <div className="font-bold text-base leading-tight">SketchShelf</div>
            <div className="text-[11px] text-text-secondary">Ruang Belajar</div>
          </div>
        </div>

        <nav aria-label="Navigasi utama" className="flex flex-col gap-1.5 flex-1">
          <NavLink to="/" end className={navLinkClass}>
            <BookOpen className="w-4 h-4" />
            <span>Rak Buku</span>
          </NavLink>
          <NavLink to="/settings" className={navLinkClass}>
            <Settings className="w-4 h-4" />
            <span>Pengaturan</span>
          </NavLink>
        </nav>

        {!isOnline && (
          <div className="mt-auto flex items-center gap-2 rounded-xl bg-bg border border-border px-3 py-2 text-xs text-text-secondary">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Mode offline</span>
          </div>
        )}
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {!isOnline && (
          <div className="md:hidden flex items-center justify-center gap-1.5 bg-card border-b border-border px-3 py-1.5 text-xs text-text-secondary">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Mode offline aktif</span>
          </div>
        )}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-card/95 backdrop-blur border-t border-border flex items-center justify-around px-2 pb-[env(safe-area-inset-bottom)]"
      >
        <NavLink to="/" end className={mobileLinkClass}>
          <BookOpen className="w-5 h-5" />
          <span>Rak Buku</span>
        </NavLink>
        <NavLink to="/settings" className={mobileLinkClass}>
          <Settings className="w-5 h-5" />
          <span>Pengaturan</span>
        </NavLink>
      </nav>
    </div>
  );
}
