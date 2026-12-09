import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { MessagesScreen } from '../messages/MessagesScreen';
import { ReviewsScreen } from '../reviews/ReviewsScreen';
import { ArchivedScreen } from './ArchivedScreen';

const SHOP = `AKfycb${'a'.repeat(60)}`;
const message = { messageId: 'm1', name: 'Ada', goodId: '', goodName: '', email: 'ada@example.com', phone: '', message: 'A cake please', answered: false, archived: true, createdAt: '2026-12-01T10:00:00Z' };
const review = { reviewId: 'r1', name: 'Bea', stars: 5, review: 'Great bread', shown: false, archived: true, createdAt: '2026-12-02T10:00:00Z' };

function renderArchive(colorScheme: 'light' | 'dark' = 'light') {
  return renderWithProviders(
    <MemoryRouter initialEntries={['/admin/inbox/archived']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/inbox/archived" element={<ArchivedScreen />} />
          <Route path="/admin/inbox" element={<MessagesScreen />} />
          <Route path="/admin/inbox/reviews" element={<ReviewsScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    { colorScheme, accent: '#2255aa' },
  );
}

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  act(() => window.dispatchEvent(new Event('online')));
});

describe('Archived Inbox', () => {
  it.each(['light', 'dark'] as const)('shows both kinds, restores them, and keeps active items out (%s)', async (scheme) => {
    let messages = [message, { ...message, messageId: 'active', name: 'Active customer', archived: false }];
    let reviews = [review];
    const mock = stubShop({
      'messages.list': () => ok({ messages }),
      'reviews.list': () => ok({ reviews }),
      'messages.archive': () => {
        messages = messages.map((m) => ({ ...m, archived: false }));
        return ok({ messages });
      },
      'reviews.archive': () => {
        reviews = reviews.map((r) => ({ ...r, archived: false }));
        return ok({ reviews });
      },
    });
    renderArchive(scheme);
    expect(screen.getByRole('radio', { name: 'Archived' })).toBeChecked();
    const messageCard = await screen.findByLabelText('Message from Ada');
    const reviewCard = await screen.findByLabelText('Review from Bea');
    expect(screen.queryByLabelText('Message from Active customer')).not.toBeInTheDocument();
    expect(within(reviewCard).queryByRole('switch')).not.toBeInTheDocument();
    await userEvent.click(within(messageCard).getByRole('button', { name: 'Restore' }));
    await userEvent.click(within(reviewCard).getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText(/No archived messages or reviews/)).toBeInTheDocument();
    await waitFor(() => {
      expect(sentRequests(mock).find((r) => r.action === 'messages.archive')?.payload).toEqual({ messageId: 'm1', archived: false });
      expect(sentRequests(mock).find((r) => r.action === 'reviews.archive')?.payload).toEqual({ reviewId: 'r1', archived: false });
    });
    await userEvent.click(screen.getByRole('radio', { name: 'Messages' }));
    expect(await screen.findByLabelText('Message from Ada')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Reviews' }));
    const restoredReview = await screen.findByLabelText('Review from Bea');
    expect(within(restoredReview).getByRole('switch', { name: 'Show on storefront' })).not.toBeChecked();
  });

  it.each([
    ['message', 'Message from Ada', 'messages.delete', { messageId: 'm1' }],
    ['review', 'Review from Bea', 'reviews.delete', { reviewId: 'r1' }],
  ] as const)('only deletes an archived %s after confirmation and supports Cancel', async (_kind, cardLabel, action, payload) => {
    const mock = stubShop({
      'messages.list': ok({ messages: [message] }),
      'reviews.list': ok({ reviews: [review] }),
      [action]: ok({ messages: [], reviews: [] }),
    });
    renderArchive();
    const card = await screen.findByLabelText(cardLabel);
    await userEvent.click(within(card).getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'You want to delete this?' });
    expect(sentRequests(mock).some((r) => r.action === action)).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText(cardLabel)).toBeInTheDocument();
    expect(sentRequests(mock).some((r) => r.action === action)).toBe(false);
    await userEvent.click(within(card).getByRole('button', { name: 'Delete' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByLabelText(cardLabel)).not.toBeInTheDocument());
    await waitFor(() => expect(sentRequests(mock).find((r) => r.action === action)?.payload).toEqual(payload));
  });

  it('keeps archive actions disabled while offline', async () => {
    stubShop({ 'messages.list': ok({ messages: [message] }), 'reviews.list': ok({ reviews: [review] }) });
    renderArchive();
    await screen.findByLabelText('Message from Ada');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => window.dispatchEvent(new Event('offline')));
    for (const button of screen.getAllByRole('button', { name: /^(Restore|Delete)$/ })) expect(button).toBeDisabled();
  });

  it('shows loading and a retryable error instead of an empty archive when either list fails', async () => {
    stubShop({ 'messages.list': fail('NOT_FOUND', 'Unknown action'), 'reviews.list': ok({ reviews: [review] }) });
    renderArchive();
    expect(screen.getByLabelText('Loading your archive')).toBeInTheDocument();
    expect(await screen.findByText(/Couldn’t load your archive/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
