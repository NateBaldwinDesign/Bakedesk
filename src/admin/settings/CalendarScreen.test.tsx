import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { CalendarData, CalendarSyncData } from '../../logic/calendarContracts';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { CalendarScreen, syncResultText } from './CalendarScreen';

const SHOP = `AKfycb${'a'.repeat(60)}`;
const OFF: CalendarData = { on: false, target: 'bakedesk', syncedAt: '' };
const synced = (values: Partial<CalendarSyncData> = {}): CalendarSyncData => ({
  on: true,
  target: 'bakedesk',
  syncedAt: '2026-12-01T15:00:00.000Z',
  added: 0,
  removed: 0,
  more: false,
  ...values,
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/calendar']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/calendar" element={<CalendarScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const payloadOf = (shop: ReturnType<typeof stubShop>, action: string) => sentRequests(shop).find((r) => r.action === action)?.payload;

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CalendarScreen', () => {
  it.each(['light', 'dark'] as const)('turns sync on with the chosen calendar and this site’s address, in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'calendar.get': ok(OFF), 'calendar.save': ok(synced({ target: 'main', added: 3 })) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const toggle = await screen.findByRole('switch', { name: /Add orders and drops/ });
    expect(toggle).not.toBeChecked();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();
    expect(screen.getByText('Not synced yet.')).toBeInTheDocument();
    await userEvent.click(toggle);
    await userEvent.click(screen.getByRole('radio', { name: /My main calendar/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save calendar' }));
    expect(await screen.findByText('Calendar settings saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeEnabled();
    await waitFor(() =>
      expect(payloadOf(shop, 'calendar.save')).toEqual({
        on: true,
        target: 'main',
        siteUrl: `${window.location.origin}${window.location.pathname}`,
      }),
    );
  });

  it('saves while offline and holds the change (D-134)', async () => {
    const shop = stubShop({ 'calendar.get': ok(OFF) });
    renderScreen();
    const toggle = await screen.findByRole('switch', { name: /Add orders and drops/ });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await userEvent.click(toggle);
    await userEvent.click(screen.getByRole('button', { name: 'Save calendar' }));
    expect(await screen.findByText('Calendar settings saved')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ action: 'calendar.save', payload: { on: true } });
    expect(payloadOf(shop, 'calendar.save')).toBeUndefined();
  });

  it('warns that turning it off removes the events, and syncs on request', async () => {
    const shop = stubShop({ 'calendar.get': ok({ on: true, target: 'bakedesk', syncedAt: '2026-12-01T15:00:00.000Z' }), 'calendar.sync': ok(synced()) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Sync now' }));
    expect(await screen.findByText('Your calendar is already up to date.')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'calendar.sync')).toBe(true);
    expect(screen.getByText(/^Last synced/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: /Add orders and drops/ }));
    expect(screen.getByText(/removes the events Annathan Farms added to your calendar/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeDisabled();
  });

  it('asks the baker to update an old shop script', async () => {
    stubShop({ 'calendar.get': fail('NOT_FOUND', 'Unknown action') });
    renderScreen();
    expect(await screen.findByText(/Update your shop script to the newest version to use Google Calendar/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('syncResultText', () => {
  it('says what changed and when more is left', () => {
    expect(syncResultText({ added: 1, removed: 2, more: true })).toBe(
      'Calendar updated: added 1 event, removed 2 events. There’s more to do; Annathan Farms finishes it with your next change or sync.',
    );
  });
});
