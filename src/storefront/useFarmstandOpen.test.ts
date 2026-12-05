import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useFarmstandOpen } from './useFarmstandOpen';

describe('useFarmstandOpen (FS-03)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows closed the moment it closes itself, without a reload', () => {
    vi.useFakeTimers({ now: new Date('2026-11-30T17:00:00Z') });
    const { result } = renderHook(() => useFarmstandOpen('2026-11-30T18:00:00Z'));
    expect(result.current).toBe(true);
    act(() => {
      vi.advanceTimersByTime(60 * 60 * 1000 + 1000);
    });
    expect(result.current).toBe(false);
  });

  it('is closed when blank or already past, and checks newer shop data against the clock now', () => {
    vi.useFakeTimers({ now: new Date('2026-11-30T17:00:00Z') });
    const { result, rerender } = renderHook(({ until }) => useFarmstandOpen(until), { initialProps: { until: '' } });
    expect(result.current).toBe(false);
    vi.setSystemTime(new Date('2026-11-30T19:00:00Z'));
    rerender({ until: '2026-11-30T18:00:00Z' });
    expect(result.current).toBe(false);
    rerender({ until: '2026-11-30T20:00:00Z' });
    expect(result.current).toBe(true);
  });
});
