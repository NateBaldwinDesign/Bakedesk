import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { createQueryClient } from '../../AppProviders';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from './saveQueue';
import { UnsentChanges } from './UnsentChanges';
import { patch, useInstantSave } from './useInstantSave';

const SHOP = `AKfycb${'c'.repeat(60)}`;
const reply = (body: object) => new Response(JSON.stringify({ version: '0.57.0', serverTime: '2026-11-24T12:00:00Z', ...body }));

beforeEach(() => {
  localStorage.clear();
  saveSessionToken(SHOP, 'secret');
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('the save list in the header (D-134)', () => {
  it('shows nothing when everything is saved', () => {
    renderWithProviders(<UnsentChanges shopId={SHOP} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('counts changes kept while offline, in %s mode', async (colorScheme) => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderWithProviders(<UnsentChanges shopId={SHOP} />, { colorScheme, accent: '#2F6B4F' });
    act(() => saveQueue.add(SHOP, { action: 'messages.answer', payload: {}, label: 'Mark Ana’s message answered', items: [] }));
    await userEvent.click(await screen.findByRole('button', { name: /1 unsent/ }));
    expect(await screen.findByText(/will be sent to your Sheet when you’re back online/)).toBeInTheDocument();
    expect(screen.getByText('Mark Ana’s message answered')).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('lists a change that didn’t save, with the shop’s reason, and dismisses it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply({ ok: false, error: { code: 'CONFLICT', message: 'This was changed somewhere else.' } })),
    );
    renderWithProviders(<UnsentChanges shopId={SHOP} />);
    act(() => saveQueue.add(SHOP, { action: 'tags.save', payload: {}, label: 'Rename Vegan', items: ['tags:t1'] }));
    await userEvent.click(await screen.findByRole('button', { name: /1 didn’t save/ }));
    expect(await screen.findByText('Didn’t save: Rename Vegan')).toBeInTheDocument();
    expect(screen.getByText('This was changed somewhere else.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    // The popover is still fading in under jsdom, so its buttons count as hidden.
    await userEvent.click(screen.getByRole('button', { name: 'OK', hidden: true }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /didn’t save/ })).not.toBeInTheDocument());
  });
});

describe('useInstantSave (D-134)', () => {
  it('changes the screen’s data at once and sends the change with when it was read', async () => {
    const fetchMock = vi.fn(async () => reply({ ok: true, data: {} }));
    vi.stubGlobal('fetch', fetchMock);
    const client = createQueryClient();
    client.setQueryData(['tags', SHOP], { names: ['Vegan'] }, { updatedAt: Date.parse('2026-11-24T11:00:00Z') });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useInstantSave(SHOP), { wrapper });

    await act(() =>
      result.current({
        action: 'tags.save',
        payload: { tag: { tagId: 't1', name: 'Plant based' } },
        label: 'Rename Vegan',
        items: ['tags:t1'],
        patches: [patch<{ names: string[] }>(['tags', SHOP], () => ({ names: ['Plant based'] }))],
      }),
    );
    expect(client.getQueryData(['tags', SHOP])).toEqual({ names: ['Plant based'] });
    expect(client.getQueryState(['tags', SHOP])?.dataUpdatedAt).toBe(Date.parse('2026-11-24T11:00:00Z'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
    const body = JSON.parse(String(calls[0]?.[1].body));
    expect(body).toMatchObject({ action: 'tags.save', token: 'secret', payload: { tag: { tagId: 't1' } } });
    expect(Date.parse(body.seenAt)).toBeGreaterThan(0);
    await waitFor(() => expect(saveQueue.status(SHOP).pending).toEqual([]));
  });
});
