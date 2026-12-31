import { useEffect, useRef } from 'react';

export const DEFAULT_VAULT_IDLE_MS = 2 * 60 * 1000; // 2 menit

export function getEffectiveIdleTimeoutMs(overrideMs?: number): number {
  if (typeof overrideMs === 'number' && overrideMs > 0) {
    return overrideMs;
  }
  const winOverride = (
    window as Window & { __SKETCHSHELF_VAULT_IDLE_MS__?: number }
  ).__SKETCHSHELF_VAULT_IDLE_MS__;
  if (typeof winOverride === 'number' && winOverride > 0) {
    return winOverride;
  }
  return DEFAULT_VAULT_IDLE_MS;
}

export function useIdleLock(
  active: boolean,
  onLock: () => void,
  timeoutMs?: number
): void {
  const onLockRef = useRef(onLock);
  onLockRef.current = onLock;

  useEffect(() => {
    if (!active) return;

    const effectiveTimeout = getEffectiveIdleTimeoutMs(timeoutMs);
    let timerId = window.setTimeout(() => {
      onLockRef.current();
    }, effectiveTimeout);

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        onLockRef.current();
      }, effectiveTimeout);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        onLockRef.current();
      }
    };

    const handlePageHide = () => {
      onLockRef.current();
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'wheel',
      'scroll',
    ];
    for (const evt of events) {
      window.addEventListener(evt, resetTimer, { passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearTimeout(timerId);
      for (const evt of events) {
        window.removeEventListener(evt, resetTimer);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [active, timeoutMs]);
}
