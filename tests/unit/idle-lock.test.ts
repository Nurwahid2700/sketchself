import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIdleLock } from '@/hooks/useIdleLock';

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
});
