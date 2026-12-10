import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, PING, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { DropsListData } from '../../logic/dropContracts';
import type { OrderSummary, OrdersListData } from '../../logic/orderContracts';
import { saveSessionToken } from '../auth/session';
import { OrdersTab as OrdersScreen } from './OrdersList';

const SHOP = `AKfycb${'f'.repeat(60)}`;

const summary = (changes: Partial<OrderSummary> = {}): OrderSummary => ({
  orderId: 'o1',
  orderNumber: '1001',
  dropId: 'd1',
  status: 'Confirmed',
  customerName: 'Ada Baker',
  dueDate: '2026-12-24',
  dueTime: '14:30',
  itemSummary: '2 × Chocolate Chip +1',
  total: 4500,
  balanceDue: 2000,
  customerMarkedPaid: false,
  canceledByCustomer: false,
  needsReminder: [],
  delivery: false,
  ...changes,
});

const list = (changes: Partial<OrdersListData> = {}): OrdersListData => ({
  orders: [summary()],
  requestCount: 0,
  truncated: false,
  problems: [],
  ...changes,
});

const DROP = '/admin/orders?drop=d1';

const holiday = {
  dropId: 'd1', name: 'Holiday pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-11-28', closesOn: '2026-12-05',
  goods: [], ended: false, photoUrl: '', colors: null, heroIcons: ['gift', 'cake', 'star'] as ['gift', 'cake', 'star'], ordered: {},
};
const drops = (today = '2026-11-30'): DropsListData => ({ drops: [holiday], today });

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}, path = DROP) =>
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/orders" element={<OrdersScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const listRequests = (shop: ReturnType<typeof stubShop>) =>
  sentRequests(shop)
    .filter((r) => r.action === 'orders.list')
    .map((r) => r.payload);

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Orders page (ADMIN-ORDERS-02)', () => {
  it.each(['light', 'dark'] as const)('keeps overdue follow-up visible with partial and reported payments in %s mode', async (colorScheme) => {
    stubShop({ ping: PING, 'orders.list': ok(list({
      overdueCount: 1, requestCount: 1,
      orders: [summary({ status: 'Request', paymentOverdue: true, paymentDueDate: '2026-12-21', customerMarkedPaid: true })],
    })) });
    renderScreen({ colorScheme, accent: '#2255aa' }, `${DROP}&view=requests`);
    expect(await screen.findByText('1 order has overdue payment')).toBeInTheDocument();
    const card = screen.getByRole('link', { name: 'Order 1001, Ada Baker' });
    expect(within(card).getByText('Payment overdue')).toBeInTheDocument();
    expect(within(card).getByText('Partly paid')).toBeInTheDocument();
    expect(within(card).getByText('Says they paid')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search orders' }), 'other');
    expect(screen.getByText('1 order has overdue payment')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('shows orders as one grouped list with status, due date and balance in %s mode', async (colorScheme) => {
    stubShop({
      ping: PING,
      'orders.list': ok(list({ orders: [summary(), summary({ orderId: 'o2', customerName: 'Grace', status: 'Request', balanceDue: null, total: null, dueTime: null, customerMarkedPaid: true })] })),
    });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const card = await screen.findByRole('link', { name: 'Order 1001, Ada Baker' });
    expect(card).toHaveAttribute('href', '/admin/order?id=o1');
    expect(within(card).getByText('Confirmed')).toBeInTheDocument();
    expect(within(card).getByText('Thu, Dec 24 · 2:30 PM')).toBeInTheDocument();
    expect(within(card).getByText('2 × Chocolate Chip +1')).toBeInTheDocument();
    expect(within(card).getByText('$20.00 due')).toBeInTheDocument();
    const second = screen.getByRole('link', { name: 'Order 1001, Grace' });
    expect(within(second).getByText('Not priced yet')).toBeInTheDocument();
    expect(within(second).getByText('Says they paid')).toBeInTheDocument();
    expect(within(second).queryByText('Canceled by customer')).not.toBeInTheDocument();
    expect(within(second).getByText('Thu, Dec 24')).toBeInTheDocument();
    const group = screen.getByRole('list', { name: 'Orders' });
    expect(within(group).getAllByRole('listitem')).toHaveLength(2);
  });

  it('marks orders the customer canceled', async () => {
    stubShop({ ping: PING, 'orders.list': ok(list({ orders: [summary({ status: 'Canceled', canceledByCustomer: true })] })) });
    renderScreen({}, `${DROP}&view=complete`);
    const card = await screen.findByRole('link', { name: 'Order 1001, Ada Baker' });
    expect(within(card).getByText('Canceled by customer')).toBeInTheDocument();
  });

  it('tags orders that need a texted reminder', async () => {
    stubShop({ ping: PING, 'orders.list': ok(list({ orders: [summary({ needsReminder: ['pickup'] }), summary({ orderId: 'o2', orderNumber: '1002', customerName: 'Grace' })] })) });
    renderScreen();
    expect(within(await screen.findByRole('link', { name: 'Order 1001, Ada Baker' })).getByText('Needs reminder')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Order 1002, Grace' })).queryByText('Needs reminder')).not.toBeInTheDocument();
  });

  it('tags finished orders that still have money owed (BK-01)', async () => {
    stubShop({ ping: PING, 'orders.list': ok(list({ orders: [summary({ status: 'Complete' }), summary({ orderId: 'o2', orderNumber: '1002', customerName: 'Grace', status: 'Complete', balanceDue: 0 })] })) });
    renderScreen({}, `${DROP}&view=complete`);
    expect(within(await screen.findByRole('link', { name: 'Order 1001, Ada Baker' })).getByText('Balance owed')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Order 1002, Grace' })).queryByText('Balance owed')).not.toBeInTheDocument();
  });

  it('starts on Open, switches segments, shows the request count and searches', async () => {
    const shop = stubShop({ ping: PING, 'orders.list': ok(list({ orders: [], requestCount: 3 })) });
    renderScreen();
    expect(await screen.findByText('No open orders. Orders with full payment verified will show up here.')).toBeInTheDocument();
    expect(screen.getByLabelText('3 new')).toBeInTheDocument();
    expect(listRequests(shop)[0]).toEqual({ view: 'open', search: '', dropId: 'd1' });

    await userEvent.click(screen.getByText('Requests'));
    expect(await screen.findByText(/No unpaid orders/)).toBeInTheDocument();
    expect(listRequests(shop)).toContainEqual({ view: 'requests', search: '', dropId: 'd1' });

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search orders' }), 'ada');
    expect(await screen.findByText('No orders match “ada”.')).toBeInTheDocument();
    await waitFor(() => expect(listRequests(shop)).toContainEqual({ view: 'requests', search: 'ada', dropId: 'd1' }));
  });

  it.each([
    ['?view=complete', 'complete'],
    ['?view=nonsense', 'open'],
  ])('opens the list named in the address (%s)', async (query, view) => {
    const shop = stubShop({ ping: PING, 'orders.list': ok(list({ orders: [] })) });
    renderScreen({}, `${DROP}&${query.slice(1)}`);
    await waitFor(() => expect(listRequests(shop)[0]).toEqual({ view, search: '', dropId: 'd1' }));
  });

  it('counts this drop’s requests, and adds new orders to this drop', async () => {
    stubShop({ ping: PING, 'orders.list': ok(list({ requestCount: 9, dropRequestCount: 2 })) });
    renderScreen();
    expect(await screen.findByLabelText('2 new')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New order' })).toHaveAttribute('href', '/admin/orders/new?drop=d1');
  });

  it('lists the orders without a drop', async () => {
    const shop = stubShop({ ping: PING, 'orders.list': ok(list()) });
    renderScreen({}, '/admin/orders?drop=none');
    expect(await screen.findByRole('link', { name: 'Order 1001, Ada Baker' })).toBeInTheDocument();
    expect(listRequests(shop)[0]).toEqual({ view: 'open', search: '', dropId: null });
    expect(screen.getByRole('link', { name: 'New order' })).toHaveAttribute('href', '/admin/orders/new');
  });

  it('starts on the drop that’s open, and a cleared filter stays cleared', async () => {
    const shop = stubShop({ ping: PING, 'drops.list': ok(drops()), 'orders.list': ok(list()) });
    renderScreen({}, '/admin/orders');
    const filter = await screen.findByRole('combobox', { name: 'Filter by drop' });
    await waitFor(() => expect(filter).toHaveValue('d1'));
    await waitFor(() => expect(listRequests(shop)[0]).toEqual({ view: 'open', search: '', dropId: 'd1' }));
    expect(screen.getByRole('link', { name: 'Bake & print' })).toHaveAttribute('href', '/admin/print?drop=d1');
    await userEvent.selectOptions(filter, 'All orders');
    await waitFor(() => expect(listRequests(shop)).toContainEqual({ view: 'open', search: '', dropId: undefined }));
    await userEvent.click(screen.getByText('Requests'));
    await waitFor(() => expect(listRequests(shop)).toContainEqual({ view: 'requests', search: '' }));
    expect(filter).toHaveValue('all');
    expect(screen.getByRole('option', { name: 'No drop' })).toBeInTheDocument();
  });

  it('shows every order when no drop is open', async () => {
    const shop = stubShop({ ping: PING, 'drops.list': ok(drops('2026-12-20')), 'orders.list': ok(list()) });
    renderScreen({}, '/admin/orders');
    await screen.findByRole('link', { name: 'Order 1001, Ada Baker' });
    expect(listRequests(shop)).toEqual([{ view: 'open', search: '' }]);
    expect(screen.getByRole('combobox', { name: 'Filter by drop' })).toHaveValue('all');
    expect(screen.getByRole('link', { name: 'Bake & print' })).toHaveAttribute('href', '/admin/print');
  });

  it.each(['light', 'dark'] as const)('badges each order with its drop’s name in %s mode', async (colorScheme) => {
    stubShop({ ping: PING, 'drops.list': ok(drops()), 'orders.list': ok(list({ orders: [summary(), summary({ orderId: 'o2', customerName: 'Grace', dropId: '' })] })) });
    renderScreen({ colorScheme, accent: '#2255aa' }, '/admin/orders?drop=all');
    const card = await screen.findByRole('link', { name: 'Order 1001, Ada Baker' });
    expect(await within(card).findByText('Holiday pies')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Order 1001, Grace' })).queryByText('Holiday pies')).not.toBeInTheDocument();
  });

  it('shows rows it could not read and the truncation note', async () => {
    stubShop({
      ping: PING,
      'orders.list': ok(list({ truncated: true, problems: ['Orders row 4 was skipped: col "due_date" should be a date.'] })),
    });
    renderScreen();
    expect(await screen.findByText('Some rows in your Orders tab couldn’t be read')).toBeInTheDocument();
    expect(screen.getByText(/Orders row 4 was skipped/)).toBeInTheDocument();
    expect(screen.getByText('Showing the first 200 orders. Search to find others.')).toBeInTheDocument();
  });

  it('shows a loading skeleton, then an error with Try again', async () => {
    let reply = fail('SERVER', 'The Orders tab is missing the column "status".');
    const shop = stubShop({ ping: PING, 'orders.list': () => reply });
    renderScreen();
    expect(screen.getByLabelText('Loading orders')).toBeInTheDocument();
    expect(await screen.findByText('Couldn’t load your orders', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText('The Orders tab is missing the column "status".')).toBeInTheDocument();
    reply = ok(list());
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Order 1001, Ada Baker' })).toBeInTheDocument();
    expect(listRequests(shop).length).toBeGreaterThanOrEqual(2);
  });

  it('sets the Home Screen badge to the request count where supported', async () => {
    const setAppBadge = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'setAppBadge', { value: setAppBadge, configurable: true });
    onTestFinished(() => {
      Reflect.deleteProperty(navigator, 'setAppBadge');
    });
    stubShop({ ping: PING, 'orders.list': ok(list({ requestCount: 2 })) });
    renderScreen();
    await waitFor(() => expect(setAppBadge).toHaveBeenCalledWith(2));
  });
});

describe('Test orders (TEST-01)', () => {
  it.each(['light', 'dark'] as const)('tags test orders and deletes them after asking (%s)', async (colorScheme) => {
    let deleted = false;
    const shop = stubShop({
      ping: PING,
      'orders.list': () => ok(list({ orders: deleted ? [summary()] : [summary(), summary({ orderId: 'o2', customerName: 'Tess', isTest: true })] })),
      'orders.deleteTests': () => {
        deleted = true;
        return ok({ deleted: 1 });
      },
    });
    renderScreen({ colorScheme });
    const card = await screen.findByRole('link', { name: 'Order 1001, Tess' });
    expect(within(card).getByText('Test order')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'Order 1001, Ada Baker' })).queryByText('Test order')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete test orders' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete test orders' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Order 1001, Tess' })).not.toBeInTheDocument());
    expect(sentRequests(shop).some((r) => r.action === 'orders.deleteTests')).toBe(true);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete test orders' })).not.toBeInTheDocument());
  });

  it('hides Delete test orders when there are no test orders', async () => {
    stubShop({ ping: PING, 'orders.list': ok(list()) });
    renderScreen();
    await screen.findByRole('link', { name: 'Order 1001, Ada Baker' });
    expect(screen.queryByRole('button', { name: 'Delete test orders' })).not.toBeInTheDocument();
  });
});
