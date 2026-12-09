import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { ShopMessage } from '../../logic/messageContracts';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { MessagesScreen } from './MessagesScreen';

const SHOP = `AKfycb${'m'.repeat(60)}`;
const LONG = 'Extraordinarily '.repeat(12).trim();

const message = (changes: Partial<ShopMessage> = {}): ShopMessage => ({
  messageId: 'm1', goodId: 'g1', goodName: 'Sourdough', name: 'Ada Baker', email: 'ada@example.com', phone: '(555) 123-4567',
  message: 'Two loaves on Friday?', answered: false, createdAt: '2026-11-29T10:00:00Z', ...changes,
});

const renderAt = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/inbox']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/inbox" element={<MessagesScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Messages (BK-03)', () => {
  it.each(['light', 'dark'] as const)('lists messages with the good, contact links and the Inbox switch, in %s mode', async (colorScheme) => {
    stubShop({ 'messages.list': ok({ messages: [message(), message({ messageId: 'm2', name: LONG, goodName: '', message: LONG, answered: true })] }) });
    renderAt({ colorScheme, accent: '#2255aa' });
    const card = await screen.findByLabelText('Message from Ada Baker');
    expect(within(card).getByText(/About Sourdough/)).toBeInTheDocument();
    expect(within(card).getByText('New')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'ada@example.com' })).toHaveAttribute('href', 'mailto:ada@example.com');
    expect(within(card).getByRole('link', { name: '(555) 123-4567' })).toHaveAttribute('href', 'tel:5551234567');
    expect(within(screen.getByLabelText(`Message from ${LONG}`)).getByText('Answered')).toBeInTheDocument();
    // Inbox is a main tab now, so the Inbox switch replaces the back control (NAV-DROPS-01).
    expect(screen.getByRole('radio', { name: 'Messages' })).toBeChecked();
  });

  it('marks a message answered at once and sends it in the background (D-134)', async () => {
    const mock = stubShop({
      'messages.list': ok({ messages: [message()] }),
      'messages.answer': ok({ messages: [message({ answered: true })] }),
    });
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Mark answered' }));
    expect(screen.getByText('Answered')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark as new' })).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(mock).at(-1)).toMatchObject({ action: 'messages.answer', payload: { messageId: 'm1', answered: true } }),
    );
  });

  it('keeps the change on screen while offline and holds it to send later', async () => {
    const mock = stubShop({ 'messages.list': ok({ messages: [message()] }) });
    renderAt();
    const button = await screen.findByRole('button', { name: 'Mark answered' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await userEvent.click(button);
    expect(screen.getByText('Answered')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toHaveLength(1);
    expect(sentRequests(mock).some((request) => request.action === 'messages.answer')).toBe(false);
  });

  it('says when there are no messages yet', async () => {
    stubShop({ 'messages.list': ok({ messages: [] }) });
    renderAt();
    expect(await screen.findByText(/No messages yet/)).toHaveTextContent('Customers can send a special request');
    expect(screen.getByText('Special requests and questions about goods. Reply by email or text.')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('archives immediately and leaves archived messages out of the active list (%s)', async (colorScheme) => {
    const mock = stubShop({
      'messages.list': ok({ messages: [message(), message({ messageId: 'old', name: 'Archived customer', archived: true })] }),
      'messages.archive': ok({ messages: [message({ archived: true })] }),
    });
    renderAt({ colorScheme, accent: '#2255aa' });
    const card = await screen.findByLabelText('Message from Ada Baker');
    expect(screen.queryByLabelText('Message from Archived customer')).not.toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Archive' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText(/No active messages/)).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(mock).find((r) => r.action === 'messages.archive')?.payload).toEqual({ messageId: 'm1', archived: true }));
  });

  it('asks for a script update on an older script, and offers to try again', async () => {
    stubShop({ 'messages.list': fail('NOT_FOUND', 'Unknown action') });
    renderAt();
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
