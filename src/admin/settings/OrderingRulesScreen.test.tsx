import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import type { ScheduleData } from '../../logic/scheduleContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { OrderingRulesScreen } from './OrderingRulesScreen';

// Pause and blocked days moved here from the Schedule (NAV-DROPS-01); these tests come from ScheduleScreen.test.tsx.
const SHOP = `AKfycb${'s'.repeat(60)}`;

const schedule = (changes: Partial<ScheduleData> = {}): ScheduleData => ({
  today: '2026-12-10',
  paused: false,
  maxOrdersPerDay: 5,
  leadTimeDays: 3,
  bookingHorizonMonths: 3,
  blockedDates: [
    { date: '2026-12-25', reason: 'Christmas with family' },
    { date: '2026-11-01', reason: 'Already past' },
  ],
  orderCounts: {},
  ...changes,
});

const settings: SettingsData = {
  settings: { paused: 'TRUE' },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
};

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/ordering']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/ordering" element={<OrderingRulesScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-10T18:00:00Z'));
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Ordering rules', () => {
  it.each(['light', 'dark'] as const)('shows the pause switch and upcoming blocked days in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings), 'schedule.get': ok(schedule()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(screen.getByLabelText('Loading your ordering rules')).toBeInTheDocument();
    expect(await screen.findByRole('switch', { name: /Pause orders/ })).not.toBeChecked();
    expect(screen.getByRole('heading', { level: 1, name: 'Ordering rules' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toHaveAttribute('href', '/admin/more');
    const list = screen.getByRole('list', { name: 'Blocked days' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Christmas with family')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'schedule.get')).toMatchObject({ payload: { month: '2026-12' }, token: SESSION_TOKEN });
  });

  it('blocks a day with a reason', async () => {
    const shop = stubShop({ 'settings.get': ok(settings), 'schedule.get': ok(schedule()), 'blocked.save': ok({ blockedDates: [] }) });
    renderScreen();
    const block = await screen.findByRole('button', { name: 'Block this day' });
    expect(block).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Day to block'), '2026-12-18');
    await userEvent.type(screen.getByLabelText('Reason (optional)'), 'Farmers market');
    await userEvent.click(block);
    expect(await screen.findByText('Day blocked')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Blocked days' })).getByText('Farmers market')).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'blocked.save')).toMatchObject({
        payload: { date: '2026-12-18', reason: 'Farmers market', remove: false },
      }),
    );
  });

  it('unblocks a day', async () => {
    const shop = stubShop({ 'settings.get': ok(settings), 'schedule.get': ok(schedule()), 'blocked.save': ok({ blockedDates: [] }) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Unblock Friday, December 25' }));
    expect(await screen.findByText('Day unblocked')).toBeInTheDocument();
    expect(screen.getByText('No days blocked.')).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'blocked.save')).toMatchObject({ payload: { date: '2026-12-25', remove: true } }),
    );
  });

  it('pauses orders from the switch', async () => {
    const shop = stubShop({ 'settings.get': ok(settings), 'schedule.get': ok(schedule()), 'settings.save': ok(settings) });
    renderScreen();
    const address = await screen.findByRole('textbox', { name: 'Pickup address' });
    await userEvent.type(address, '12 Oak St');
    await userEvent.click(screen.getByRole('switch', { name: /Pause orders/ }));
    expect(await screen.findByText('Orders paused')).toBeInTheDocument();
    // Pausing saves alone; the unsaved address stays put until Save (DELIVERY-02).
    expect(address).toHaveValue('12 Oak St');
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'settings.save')).toHaveProperty('payload', { values: { paused: 'TRUE' } }));
  });

  it('shows orders as paused at once, while the change is still sending (D-134)', async () => {
    const shop = stubShop({ 'settings.get': ok(settings), 'schedule.get': ok(schedule()), 'settings.save': ok(settings) });
    const answer = shop.getMockImplementation()!;
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    shop.mockImplementation(async (url, init) => {
      if ((JSON.parse(String(init?.body)) as { action: string }).action === 'settings.save') await gate;
      return answer(url, init);
    });
    renderScreen();
    const toggle = await screen.findByRole('switch', { name: /Pause orders/ });
    await userEvent.click(toggle);
    expect(await screen.findByText('Orders paused')).toBeInTheDocument();
    expect(toggle).toBeChecked();
    expect(screen.getByText('Orders are paused')).toBeInTheDocument();
    release();
    await waitFor(() => expect(saveQueue.status(SHOP).pending).toEqual([]));
    expect(toggle).toBeChecked();
  });

  it('says when orders are paused', async () => {
    stubShop({ 'settings.get': ok(settings), 'schedule.get': ok(schedule({ paused: true })) });
    renderScreen();
    expect(await screen.findByText('Orders are paused')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Pause orders/ })).toBeChecked();
  });

  it("shows the shop's own message and a Try again button when the rules can't load", async () => {
    stubShop({ 'settings.get': ok(settings), 'schedule.get': fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.') });
    renderScreen();
    expect(await screen.findByText('Couldn’t load pausing and blocked days')).toBeInTheDocument();
    expect(screen.getByText(/shop script may be out of date/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Pickup address' })).toBeInTheDocument();
  });

  it('blocks a day while offline and holds the change (D-134)', async () => {
    const shop = stubShop({ 'settings.get': ok(settings), 'schedule.get': ok(schedule()) });
    renderScreen();
    await userEvent.type(await screen.findByLabelText('Day to block'), '2026-12-18');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await userEvent.click(screen.getByRole('button', { name: 'Block this day' }));
    expect(await screen.findByText('Day blocked')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ action: 'blocked.save', payload: { date: '2026-12-18', remove: false } });
    expect(sentRequests(shop).some((r) => r.action === 'blocked.save')).toBe(false);
  });
});
