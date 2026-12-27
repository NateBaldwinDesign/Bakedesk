import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { saveSessionToken } from '../auth/session';
import { tryReadChanges } from './localGate';
import { changedSince, useShopChanges } from './useShopChanges';

vi.mock('./localGate', () => ({ tryReadChanges: vi.fn() }));

describe('changedSince (FB-06)', () => {
  it('sees a moved, added or removed change number, and nothing else', () => {
    expect(changedSince({ Orders: 3, Goods: 1 }, { Orders: 3, Goods: 1 })).toBe(false);
    expect(changedSince({ Orders: 3 }, { Orders: 4 })).toBe(true);
    expect(changedSince({ Orders: 3 }, { Orders: 3, Payments: 1 })).toBe(true);
    expect(changedSince({ Orders: 3, Payments: 1 }, { Orders: 3 })).toBe(true);
  });
});

describe('useShopChanges (FB-06)', () => {
  it('calls back when a change number moves, and reports when the device can’t watch', async () => {
    const answers: (Record<string, number> | null)[] = [{ Orders: 1 }, { Orders: 1 }, { Orders: 2 }, null];
    vi.mocked(tryReadChanges).mockImplementation(async () => answers.shift() ?? null);
    saveSessionToken('shop', 'token');
    const client = new QueryClient();
    const onChange = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useShopChanges('shop', true, onChange), { wrapper });
    await waitFor(() => expect(result.current).toBe(true));
    await act(() => client.refetchQueries({ queryKey: ['shopChanges', 'shop'] }));
    expect(onChange).not.toHaveBeenCalled();
    await act(() => client.refetchQueries({ queryKey: ['shopChanges', 'shop'] }));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    await act(() => client.refetchQueries({ queryKey: ['shopChanges', 'shop'] }));
    await waitFor(() => expect(result.current).toBe(false));
  });
});
