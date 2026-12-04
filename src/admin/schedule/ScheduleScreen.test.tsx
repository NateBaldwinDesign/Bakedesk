import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import type { DropsListData } from '../../logic/dropContracts';
import type { OrderSummary, OrdersListData } from '../../logic/orderContracts';
import type { ScheduleData } from '../../logic/scheduleContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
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

const summary = (changes: Partial<OrderSummary> = {}): OrderSummary => ({
  orderId: 'o1',
  orderNumber: '1001',
  status: 'Confirmed',
  customerName: 'Ada Baker',
  dueDate: '2026-12-18',
  dueTime: '14:30',
  itemSummary: '2 × Chocolate Chip',
  total: 4500,
  balanceDue: 2000,
  customerMarkedPaid: false,
  canceledByCustomer: false,
  needsReminder: [],
  delivery: false,
  ...changes,
});

const ordersList = (orders: OrderSummary[], truncated = false): OrdersListData => ({ orders, requestCount: 0, truncated, problems: [] });

const dropsList: DropsListData = {
  today: '2026-12-10',
  drops: [
    { dropId: 'd1', name: 'Holiday cookie box', message: '', pickupDate: '2026-12-18', opensOn: '2026-12-01', closesOn: '2026-12-15', goods: [], ended: false, photoUrl: '', colors: null, ordered: {} },
    { dropId: 'd0', name: 'Fall pies', message: '', pickupDate: '2026-11-20', opensOn: '2026-11-01', closesOn: '2026-11-15', goods: [], ended: true, photoUrl: '', colors: null, ordered: {} },
  ],
};

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}, path = '/admin/schedule') =>
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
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
  saveQueue.clear(SHOP);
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
    expect(within(sheet).getByText('Blocked: Farmers market')).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'blocked.save')).toMatchObject({
        payload: { date: '2026-12-18', reason: 'Farmers market', remove: false },
      }),
    );
  });

  it('shows why a blocked day is closed and unblocks it', async () => {
    const shop = stubShop({ 'schedule.get': ok(schedule()), 'blocked.save': ok({ blockedDates: [] }) });
    renderScreen();
    await userEvent.click(await day('Friday, December 25'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Blocked: Christmas with family')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Unblock this day' }));
    expect(await screen.findByText('Day unblocked')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Block this day' })).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((r) => r.action === 'blocked.save')).toMatchObject({
        payload: { date: '2026-12-25', remove: true },
      }),
    );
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
    expect(sentRequests(shop).filter((request) => request.action === 'schedule.get').at(-1)).toMatchObject({ payload: { month: '2027-01' } });
  });

  it('pauses orders from the switch', async () => {
    const shop = stubShop({ 'schedule.get': ok(schedule()), 'settings.save': ok(settings) });
    renderScreen();
    await userEvent.click(await screen.findByRole('switch', { name: /Pause orders/ }));
    expect(await screen.findByText('Orders paused')).toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).find((r) => r.action === 'settings.save')).toMatchObject({ payload: { values: { paused: 'TRUE' } } }));
  });

  it('shows orders as paused at once, while the change is still sending (D-134)', async () => {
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
    expect(await screen.findByText('Orders paused')).toBeInTheDocument();
    expect(toggle).toBeEnabled();
    expect(toggle).toBeChecked();
    expect(screen.getByText('Orders are paused')).toBeInTheDocument();
    release();
    await waitFor(() => expect(saveQueue.status(SHOP).pending).toEqual([]));
    expect(toggle).toBeChecked();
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

  it('blocks a day while offline and holds the change (D-134)', async () => {
    const shop = stubShop({ 'schedule.get': ok(schedule()) });
    renderScreen();
    await userEvent.click(await day('Friday, December 18'));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Block this day' }));
    expect(await screen.findByText('Day blocked')).toBeInTheDocument();
    expect(within(sheet).getByText('Blocked. Customers can’t request this day.')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending[0]).toMatchObject({ action: 'blocked.save', payload: { date: '2026-12-18', remove: false } });
    expect(sentRequests(shop).some((r) => r.action === 'blocked.save')).toBe(false);
  });

  it("marks a drop's pickup day and lists that day's orders and drop in its sheet", async () => {
    stubShop({
      'schedule.get': ok(schedule()),
      'orders.list': ok(ordersList([summary(), summary({ orderId: 'o2', orderNumber: '1002', customerName: 'Grace Hopper', dueDate: '2026-12-19' })])),
      'drops.list': ok(dropsList),
    });
    renderScreen();
    await userEvent.click(await day('Friday, December 18, 2 orders, drop pickup: Holiday cookie box'));
    const sheet = await screen.findByRole('dialog', { name: 'Friday, December 18' });
    expect(await within(sheet).findByRole('link', { name: 'Drop pickup: Holiday cookie box' })).toHaveAttribute('href', '/admin/schedule/drop?id=d1');
    expect(await within(sheet).findByText('Ada Baker')).toBeInTheDocument();
    expect(within(sheet).queryByText('Grace Hopper')).not.toBeInTheDocument();
    expect(within(sheet).getByText('Finished orders aren’t listed here.')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('plans a delivery route only when asked, with directions, in %s mode', async (colorScheme) => {
    const shop = stubShop({
      'schedule.get': ok(schedule()),
      'orders.list': ok(ordersList([summary({ delivery: true }), summary({ orderId: 'o2', customerName: 'Grace Hopper', delivery: true, dueTime: null })])),
      'route.get': ok({
        date: '2026-12-18',
        home: '9 Bakery Ln',
        stops: [
          { orderId: 'o2', orderNumber: '1002', customerName: 'Grace Hopper', dueTime: null, address: '2 Elm St' },
          { orderId: 'o1', orderNumber: '1001', customerName: 'Ada Baker', dueTime: '14:30', address: '1 Oak Ave' },
        ],
        links: ['https://www.google.com/maps/dir/?api=1&origin=9'],
        sorted: true,
      }),
    });
    renderScreen({ colorScheme, accent: '#2255aa' });
    await userEvent.click(await day('Friday, December 18'));
    const sheet = await screen.findByRole('dialog', { name: 'Friday, December 18' });
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Plan delivery route' }));
    expect(sentRequests(shop).filter((r) => r.action === 'route.get')).toEqual([expect.objectContaining({ payload: { date: '2026-12-18' } })]);
    const stops = await within(sheet).findByRole('list', { name: 'Stops in order' });
    expect(within(stops).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Grace Hopper2 Elm St', 'Ada Baker, 2:30 PM1 Oak Ave']);
    const link = within(sheet).getByRole('link', { name: 'Open directions' });
    expect(link).toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&origin=9');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('says when stops are in time order, and offers no route on a day with only pickups', async () => {
    stubShop({
      'schedule.get': ok(schedule()),
      'orders.list': ok(ordersList([summary({ delivery: true }), summary({ orderId: 'o2', dueDate: '2026-12-19' })])),
      'route.get': ok({ date: '2026-12-18', home: '', stops: [{ orderId: 'o1', orderNumber: '1001', customerName: 'Ada Baker', dueTime: '14:30', address: '1 Oak Ave' }], links: ['https://www.google.com/maps/dir/?api=1&destination=1'], sorted: false }),
    });
    renderScreen();
    await userEvent.click(await day('Friday, December 18'));
    let sheet = await screen.findByRole('dialog');
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Plan delivery route' }));
    expect(await within(sheet).findByText(/Add a pickup address in Settings › Storefront content/)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await day('Saturday, December 19'));
    sheet = await screen.findByRole('dialog', { name: 'Saturday, December 19' });
    expect(await within(sheet).findByText('Ada Baker')).toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: 'Plan delivery route' })).not.toBeInTheDocument();
  });

  it("still opens a day when the orders can't load", async () => {
    stubShop({ 'schedule.get': ok(schedule()), 'orders.list': fail('SERVER', 'The shop script hit a problem.') });
    renderScreen();
    await userEvent.click(await day('Friday, December 18'));
    const sheet = await screen.findByRole('dialog', { name: 'Friday, December 18' });
    expect(await within(sheet).findByText(/Couldn’t load this day’s orders/)).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Block this day' })).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('switches to a list of orders by due date in %s mode', async (colorScheme) => {
    stubShop({
      'schedule.get': ok(schedule()),
      'orders.list': ok(
        ordersList([
          summary({ orderId: 'o3', orderNumber: '1003', customerName: 'Late Lou', dueDate: '2026-12-08' }),
          summary({ orderId: 'o2', orderNumber: '1002', customerName: 'Grace Hopper', dueDate: '2026-12-11', status: 'Request', total: null, balanceDue: null }),
          summary(),
          summary({ orderId: 'o4', orderNumber: '1004', customerName: 'Done Dee', status: 'Complete' }),
        ]),
      ),
      'drops.list': ok(dropsList),
    });
    renderScreen({ colorScheme, accent: '#2255aa' });
    await day('Friday, December 18');
    await userEvent.click(screen.getByRole('radio', { name: 'List view' }));
    const headings = (await screen.findAllByRole('heading', { level: 2 })).map((heading) => heading.textContent);
    expect(headings).toEqual(['Overdue', 'Tomorrow · Friday, December 11', 'Friday, December 18']);
    expect(screen.getByText('Late Lou')).toBeInTheDocument();
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.queryByText('Done Dee')).not.toBeInTheDocument();
    expect(screen.queryByText('Fall pies')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Drop pickup: Holiday cookie box' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Friday, December 18/ })).not.toBeInTheDocument();
  });

  it('opens straight to the list from the link, says when nothing is coming up, and switches back', async () => {
    stubShop({ 'schedule.get': ok(schedule()), 'orders.list': ok(ordersList([])) });
    renderScreen({}, '/admin/schedule?view=list');
    expect(await screen.findByText(/Nothing coming up/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'List view' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Calendar view' }));
    expect(await day('Friday, December 18')).toBeInTheDocument();
  });

  it('says when the list is cut short', async () => {
    stubShop({ 'schedule.get': ok(schedule()), 'orders.list': ok(ordersList([summary()], true)) });
    renderScreen({}, '/admin/schedule?view=list');
    expect(await screen.findByText(/The Orders tab can search for the rest/)).toBeInTheDocument();
  });

  it("offers Try again when the list can't load", async () => {
    const shop = stubShop({ 'schedule.get': ok(schedule()), 'orders.list': fail('SERVER', 'The shop script hit a problem.') });
    renderScreen({}, '/admin/schedule?view=list');
    expect(await screen.findByText('Couldn’t load your orders', {}, { timeout: 4000 })).toBeInTheDocument();
    const before = sentRequests(shop).filter((request) => request.action === 'orders.list').length;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(sentRequests(shop).filter((request) => request.action === 'orders.list').length).toBeGreaterThan(before));
  });
});
