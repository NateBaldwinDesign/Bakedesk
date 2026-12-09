import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import type { Review } from '../../logic/reviewContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { ReviewsScreen } from './ReviewsScreen';

const SHOP = `AKfycb${'r'.repeat(60)}`;
const LONG = 'Extraordinarily '.repeat(12).trim();

const review = (changes: Partial<Review> = {}): Review => ({
  reviewId: 'r1', stars: 5, name: 'Ada Baker', review: 'Best bread in town', shown: false, createdAt: '2026-11-29T10:00:00Z', ...changes,
});

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: { reviews_on: 'TRUE', ...values },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

const renderAt = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/inbox/reviews']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/inbox/reviews" element={<ReviewsScreen />} />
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

describe('Reviews (SF-R10)', () => {
  it.each(['light', 'dark'] as const)('lists reviews in the order the shop sends, with stars and the Inbox switch, in %s mode', async (colorScheme) => {
    stubShop({
      'settings.get': ok(settings()),
      'reviews.list': ok({ reviews: [review({ shown: true }), review({ reviewId: 'r2', stars: 3, name: LONG, review: LONG })] }),
    });
    renderAt({ colorScheme, accent: '#2255aa' });
    const card = await screen.findByLabelText('Review from Ada Baker');
    expect(within(card).getByRole('img', { name: '5 of 5 stars' })).toBeInTheDocument();
    expect(within(card).getByRole('switch', { name: 'Show on storefront' })).toBeChecked();
    expect(within(screen.getByLabelText(`Review from ${LONG}`)).getByRole('img', { name: '3 of 5 stars' })).toBeInTheDocument();
    expect(screen.getAllByLabelText(/^Review from/).map((el) => el.getAttribute('aria-label'))).toEqual(['Review from Ada Baker', `Review from ${LONG}`]);
    expect(screen.getByText(/1 of 6 shown/)).toBeInTheDocument();
    // Inbox is a main tab now, so the Inbox switch replaces the back control (NAV-DROPS-01).
    expect(screen.getByRole('radio', { name: 'Reviews' })).toBeChecked();
  });

  it('shows a review on the storefront', async () => {
    const mock = stubShop({
      'settings.get': ok(settings()),
      'reviews.list': ok({ reviews: [review()] }),
      'reviews.show': ok({ reviews: [review({ shown: true })] }),
    });
    renderAt();
    await userEvent.click(await screen.findByRole('switch', { name: 'Show on storefront' }));
    expect(screen.getByRole('switch', { name: 'Show on storefront' })).toBeChecked();
    expect(screen.getByText(/1 of 6 shown/)).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(mock).find((r) => r.action === 'reviews.show')?.payload).toEqual({ reviewId: 'r1', shown: true }));
  });

  it('stops a 7th review being shown', async () => {
    const six = Array.from({ length: 6 }, (_, i) => review({ reviewId: `s${i}`, name: `Shown ${i}`, shown: true }));
    stubShop({ 'settings.get': ok(settings()), 'reviews.list': ok({ reviews: [...six, review({ reviewId: 'r7', name: 'Hidden' })] }) });
    renderAt();
    const card = await screen.findByLabelText('Review from Hidden');
    expect(within(card).getByRole('switch', { name: 'Show on storefront' })).toBeDisabled();
    expect(screen.getByText(/Hide one to show another/)).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('archives a review immediately instead of offering Delete (%s)', async (colorScheme) => {
    const mock = stubShop({
      'settings.get': ok(settings()),
      'reviews.list': ok({ reviews: [review({ shown: true }), review({ reviewId: 'old', name: 'Archived customer', archived: true, shown: true })] }),
      'reviews.archive': ok({ reviews: [review({ archived: true })] }),
    });
    renderAt({ colorScheme, accent: '#2255aa' });
    const card = await screen.findByLabelText('Review from Ada Baker');
    expect(screen.queryByLabelText('Review from Archived customer')).not.toBeInTheDocument();
    expect(screen.getByText(/1 of 6 shown/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Archive' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText(/No active reviews/)).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(mock).find((r) => r.action === 'reviews.archive')?.payload).toEqual({ reviewId: 'r1', archived: true }));
  });

  it('turns taking reviews off', async () => {
    const mock = stubShop({
      'settings.get': ok(settings()),
      'reviews.list': ok({ reviews: [] }),
      'settings.save': ok(settings({ reviews_on: 'FALSE' })),
    });
    renderAt();
    const toggle = await screen.findByRole('switch', { name: /Show on storefront/ });
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    expect(screen.getByRole('switch', { name: /Show on storefront/ })).not.toBeChecked();
    await waitFor(() => expect(sentRequests(mock).find((r) => r.action === 'settings.save')?.payload).toEqual({ values: { reviews_on: 'FALSE' } }));
  });

  it('shows loading, then a friendly error with Try again', async () => {
    stubShop({ 'settings.get': ok(settings()), 'reviews.list': fail('NOT_FOUND', 'Unknown action: reviews.list') });
    renderAt();
    expect(screen.getByLabelText('Loading your reviews')).toBeInTheDocument();
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('shows a review while offline and holds the change to send later (D-134)', async () => {
    const mock = stubShop({ 'settings.get': ok(settings()), 'reviews.list': ok({ reviews: [review()] }) });
    renderAt();
    const toggle = await screen.findByRole('switch', { name: 'Show on storefront' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await userEvent.click(toggle);
    expect(screen.getByRole('switch', { name: 'Show on storefront' })).toBeChecked();
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ action: 'reviews.show', payload: { reviewId: 'r1', shown: true }, items: ['reviews:r1'] });
    expect(sentRequests(mock).some((r) => r.action === 'reviews.show')).toBe(false);
  });
});
