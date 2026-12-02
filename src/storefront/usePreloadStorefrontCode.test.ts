import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { loaded } = vi.hoisted(() => ({ loaded: [] as string[] }));
vi.mock('./GoodSheet', () => {
  loaded.push('GoodSheet');
  return {};
});
vi.mock('./RequestScreen', () => {
  loaded.push('RequestScreen');
  return {};
});

const { usePreloadStorefrontCode } = await import('./usePreloadStorefrontCode');

afterEach(() => vi.unstubAllGlobals());

describe('usePreloadStorefrontCode', () => {
  it('waits for the menu, then downloads the good sheet and order form code when idle', async () => {
    vi.stubGlobal('requestIdleCallback', (run: () => void) => window.setTimeout(run, 0));
    vi.stubGlobal('cancelIdleCallback', (handle: number) => window.clearTimeout(handle));
    const { rerender } = renderHook(({ ready }) => usePreloadStorefrontCode(ready), { initialProps: { ready: false } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(loaded).toEqual([]);

    rerender({ ready: true });
    await waitFor(() => expect(loaded).toEqual(['GoodSheet', 'RequestScreen']));
  });
});
