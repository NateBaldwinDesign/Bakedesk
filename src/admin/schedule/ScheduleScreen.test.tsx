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
import { ScheduleScreen } from './ScheduleScreen';

const SHOP = `AKfycb${'s'.repeat(60)}`;

const schedule = (changes: Partial<ScheduleData> = {}): ScheduleData => ({
  today: '2026-12-10',
  paused: false,
  maxOrdersPerDay: 5,
  leadTimeDays: 3,
  bookingHorizonMonths: 3,
  blockedDates: [{ date: '2026-12-25', reason: 'Christmas with family' }],
  orderCounts: { '2026-12-18': 2 },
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
    <MemoryRouter initialEntries={['/admin/schedule']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/schedule" element={<ScheduleScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const day = (name: string) => screen.findByRole('button', { name: new RegExp(`^${name}`) });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-10T18:00:00Z'));
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ScheduleScreen', () => {
  it.each(['light', 'dark'] as const)('shows the month with order counts and blocked days in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'schedule.get': ok(schedule()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(screen.getByLabelText('Loading your schedule')).toBeInTheDocument();
    expect(await day('Friday, December 18, 2 orders')).toHaveTextContent('2');
    expect(await day('Friday, December 25, 0 orders, blocked')).toHaveTextContent('Blocked');
    expect(screen.getByRole('switch', { name: /Pause orders/ })).not.toBeChecked();
    expect(sentRequests(shop)[0]).toMatchObject({ action: 'schedule.get', payload: { month: '2026-12' }, token: SESSION_TOKEN });
  });

  it('opens a day, shows capacity used, and blocks it with a reason', async () => {
    const shop = stubShop({ 'schedule.get': ok(schedule()), 'blocked.save': ok({ blockedDates: [] }) });
    renderScreen();
    await userEvent.click(await day('Friday, December 18'));
    const sheet = await screen.findByRole('dialog', { name: 'Friday, December 18' });
    expect(within(sheet).getByText('2 orders')).toBeInTheDocument();
    expect(within(sheet).getByText('2 of 5 spots used.')).toBeInTheDocument();
    expect(within(sheet).getByRole('link', { name: 'Print this day' })).toHaveAttribute('href', '/admin/print?from=2026-12-18&to=2026-12-18');
    expect(within(sheet).getByText('Open. Customers can request this day.')).toBeInTheDocument();

    await userEvent.type(within(sheet).getByLabelText('Reason (optional)'), 'Farmers market');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Block this day' }));
    expect(await screen.findByText('Day blocked')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'blocked.save')).toMatchObject({
      payload: { date: '2026-12-18', reason: 'Farmers market', remove: false },
    });
    expect(sentRequests(shop).filter((r) => r.action === 'schedule.get').length).toBeGreaterThan(1);
  });

  it('shows why a blocked day is closed and unblocks it', async () => {
    const shop = stubShop({ 'schedule.get': ok(schedule()), 'blocked.save': ok({ blockedDates: [] }) });
    renderScreen();
    await userEvent.click(await day('Friday, December 25'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Blocked: Christmas with family')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Unblock this day' }));
    expect(await screen.findByText('Day unblocked')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'blocked.save')).toMatchObject({
      payload: { date: '2026-12-25', remove: true },
    });
  });

  it('explains days that are too soon or have passed, without a block control on past days', async () => {
    stubShop({ 'schedule.get': ok(schedule({ maxOrdersPerDay: null })) });
    renderScreen();
    await userEvent.click(await day('Saturday, December 12'));
    let sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Too soon for new requests. You need 3 days’ notice.')).toBeInTheDocument();
    expect(within(sheet).getByText('No daily limit is set.')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await day('Wednesday, December 2,'));
    sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('This day has passed.')).toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: 'Block this day' })).not.toBeInTheDocument();
  });

  it('loads the next month from the arrow', async () => {
    const shop = stubShop({ 'schedule.get': ok(schedule()) });
    renderScreen();
    await day('Friday, December 18');
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await day('Friday, January 1,')).toBeInTheDocument();
    expect(sentRequests(shop).at(-1)).toMatchObject({ action: 'schedule.get', payload: { month: '2027-01' } });
  });

  it('pauses orders from the switch', async () => {
    const shop = stubShop({ 'schedule.get': ok(schedule()), 'settings.save': ok(settings) });
    renderScreen();
    await userEvent.click(await screen.findByRole('switch', { name: /Pause orders/ }));
    expect(await screen.findByText('Orders paused')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'settings.save')).toMatchObject({ payload: { values: { paused: 'TRUE' } } });
  });

  it('covers the pause switch with a loading overlay while saving, instead of turning it off', async () => {
    const shop = stubShop({ 'schedule.get': ok(schedule()), 'settings.save': ok(settings) });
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
    expect(await screen.findByRole('status', { name: 'Saving the pause switch' })).toBeInTheDocument();
    expect(toggle).toBeEnabled();
    expect(toggle).toBeChecked();
    release();
    expect(await screen.findByText('Orders paused')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('status', { name: 'Saving the pause switch' })).not.toBeInTheDocument());
  });

  it('says when orders are paused', async () => {
    stubShop({ 'schedule.get': ok(schedule({ paused: true })) });
    renderScreen();
    expect(await screen.findByText('Orders are paused')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Pause orders/ })).toBeChecked();
  });

  it("shows the shop's own message and a Try again button when the schedule can't load", async () => {
    stubShop({ 'schedule.get': fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.') });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your schedule')).toBeInTheDocument();
    expect(screen.getByText(/shop script may be out of date/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('turns off changes while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    stubShop({ 'schedule.get': ok(schedule()) });
    renderScreen();
    expect(await screen.findByRole('switch', { name: /Pause orders/ })).toBeDisabled();
    await userEvent.click(await day('Friday, December 18'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('button', { name: 'Block this day' })).toBeDisabled();
    expect(within(sheet).getByText('You’re offline. Connect to the internet to block or unblock days.')).toBeInTheDocument();
  });
});
