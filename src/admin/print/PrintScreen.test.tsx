import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, PING, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { seed } from '../../../tests/seed';
import type { PrintOrder } from '../../logic/reportContracts';
import { saveSessionToken } from '../auth/session';
import { PrintScreen } from './PrintScreen';

const SHOP = `AKfycb${'p'.repeat(60)}`;

const orders: PrintOrder[] = seed.orders
  .filter((order) => order.status !== 'Canceled')
  .map((order) => ({ ...order, answers: order.orderId === 'A' ? [{ label: 'Heard via', value: 'Instagram' }] : [] }));

const renderScreen = (url = '/admin/print?from=2026-12-19&to=2026-12-20', options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/print" element={<PrintScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const sheet = () => screen.findByRole('article', { name: 'Open Orders sheet' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-16T18:00:00Z'));
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PrintScreen: Open Orders sheet (P4-T01)', () => {
  it.each(['light', 'dark'] as const)('shows A, B and C grouped by day with the footer in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'reports.orders': ok({ orders, problems: [] }), ping: PING });
    renderScreen(undefined, { colorScheme, accent: '#2255aa' });
    const paper = await sheet();
    expect(within(paper).getByText('Crumb & Co')).toBeInTheDocument();
    expect(within(paper).getByText('Sat, Dec 19 · 2 orders')).toBeInTheDocument();
    expect(within(paper).getByText('Sun, Dec 20 · 1 order')).toBeInTheDocument();
    const customers = within(paper).getAllByText(/^(Maya Lopez|Jon Reyes|Priya Shah|Sam Webb)$/).map((cell) => cell.textContent);
    expect(customers).toEqual(['Maya Lopez', 'Jon Reyes', 'Priya Shah']);
    expect(within(paper).getByText('Heard via: Instagram')).toBeInTheDocument();
    expect(within(paper).getByText('Address: 12 Oak St')).toBeInTheDocument();
    expect(within(paper).getByText('3 orders · $58.50 balance due')).toBeInTheDocument();
    expect(within(paper).getByText(/Sat, Dec 19 – Sun, Dec 20 · Pending Deposit, Confirmed, Paid/)).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'reports.orders')).toMatchObject({
      payload: { from: '2026-12-19', to: '2026-12-20' },
      token: SESSION_TOKEN,
    });
  });

  it('adds requests, and hides balances, phones and day headings when switched off', async () => {
    stubShop({ 'reports.orders': ok({ orders, problems: [] }), ping: PING });
    renderScreen();
    const paper = await sheet();
    await userEvent.click(screen.getByRole('switch', { name: 'Include requests' }));
    expect(within(paper).getByText('4 orders · $94.50 balance due')).toBeInTheDocument();
    expect(within(paper).getByText('Sam Webb')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Balance due' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Group by day' }));
    expect(within(paper).getByText('4 orders')).toBeInTheDocument();
    expect(within(paper).queryByRole('columnheader', { name: 'Balance due' })).not.toBeInTheDocument();
    expect(within(paper).queryByText(/· 2 orders/)).not.toBeInTheDocument();
    expect(within(paper).getAllByText('555-0101').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('switch', { name: 'Phone numbers' }));
    expect(within(paper).queryByText('555-0101')).not.toBeInTheDocument();
  });

  it('shows internal notes only when asked, and wraps very long text', async () => {
    const long = `Leave by the side gate ${'and please knock loudly '.repeat(30)}`;
    stubShop({
      'reports.orders': ok({ orders: orders.map((o) => ({ ...o, customerNotes: long, internalNotes: 'Owes for last week' })), problems: [] }),
      ping: PING,
    });
    renderScreen();
    const paper = await sheet();
    expect(within(paper).getAllByText(`Note: ${long.trim()}`)).toHaveLength(3);
    expect(within(paper).queryByText('Internal: Owes for last week')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Internal notes' }));
    expect(within(paper).getAllByText('Internal: Owes for last week')).toHaveLength(3);
  });

  it('prints and downloads a CSV', async () => {
    stubShop({ 'reports.orders': ok({ orders, problems: [] }), ping: PING });
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const createUrl = vi.fn<(blob: Blob) => string>(() => 'blob:csv');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderScreen();
    await sheet();
    await userEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(click).toHaveBeenCalled();
    const text = await createUrl.mock.calls[0]?.[0].text();
    expect(text).toContain('Maya Lopez');
    expect(text?.split('\r\n')[0]).toBe('Due date,Due time,Order,Customer,Phone,Items,Details,Fulfillment,Status,Balance due');
  });

  it('says so when no orders are due, and turns off Print', async () => {
    stubShop({ 'reports.orders': ok({ orders: [], problems: [] }), ping: PING });
    renderScreen('/admin/print');
    expect(await screen.findByText('No orders are due in these dates.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Dates' })).toHaveValue('today');
  });

  it('asks for the next 7 days from the preset', async () => {
    const shop = stubShop({ 'reports.orders': ok({ orders: [], problems: [] }), ping: PING });
    renderScreen('/admin/print');
    await screen.findByText('No orders are due in these dates.');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Dates' }), 'next_7');
    await screen.findByText(/Wed, Dec 16 – Tue, Dec 22/);
    expect(sentRequests(shop).at(-1)).toMatchObject({ action: 'reports.orders', payload: { from: '2026-12-16', to: '2026-12-22' } });
  });

  it('explains a backwards custom range without asking the shop', async () => {
    const shop = stubShop({ ping: PING });
    renderScreen('/admin/print?from=2026-12-20&to=2026-12-19');
    expect(await screen.findByText('The start date must come before the end date.')).toBeInTheDocument();
    expect(sentRequests(shop).some((r) => r.action === 'reports.orders')).toBe(false);
  });

  it('lists rows it could not read', async () => {
    stubShop({ 'reports.orders': ok({ orders, problems: ['Orders row 9: status "Maybe" should be one of …'] }), ping: PING });
    renderScreen();
    expect(await screen.findByText('Some orders couldn’t be read')).toBeInTheDocument();
    expect(screen.getByText(/Orders row 9/)).toBeInTheDocument();
  });

  it("shows the shop's message and Try again when orders can't load", async () => {
    stubShop({ 'reports.orders': fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.'), ping: PING });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your orders')).toBeInTheDocument();
    expect(screen.getByText(/shop script may be out of date/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  });
});
