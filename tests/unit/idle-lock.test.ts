import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_VAULT_IDLE_MS, useIdleLock } from '@/hooks/useIdleLock';

describe('useIdleLock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('locks after configured idle duration and resets on activity', () => {
    const onLock = vi.fn();
    renderHook(() => useIdleLock(true, onLock, 120_000));

    act(() => {
      vi.advanceTimersByTime(100_000);
    });
    expect(onLock).not.toHaveBeenCalled();

    // User activity resets timer
    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
      vi.advanceTimersByTime(100_000);
    });
    expect(onLock).not.toHaveBeenCalled();

    // Remaining 20s passes -> locks
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it('locks immediately on pagehide', () => {
    const onLock = vi.fn();
    renderHook(() => useIdleLock(true, onLock, 120_000));

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it('uses the two-minute default and only locks on visibility change when hidden', () => {
    const onLock = vi.fn();
    const hidden = vi.spyOn(document, 'hidden', 'get');
    hidden.mockReturnValue(false);
    renderHook(() => useIdleLock(true, onLock));

    expect(DEFAULT_VAULT_IDLE_MS).toBe(120_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(onLock).not.toHaveBeenCalled();

    hidden.mockReturnValue(true);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(onLock).toHaveBeenCalledTimes(1);
    hidden.mockRestore();
  });
});
