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
  it.each(['light', 'dark'] as const)('prints only one drop’s orders, with no dates to pick, in %s mode (NAV-DROPS-01)', async (colorScheme) => {
    const shop = stubShop({ 'reports.orders': ok({ orders, problems: [] }), ping: PING });
    renderWithProviders(
      <MemoryRouter initialEntries={['/admin/drop?id=d1&tab=bake']}>
        <Routes>
          <Route element={<Outlet context={{ shopId: SHOP }} />}>
            <Route path="/admin/drop" element={<PrintScreen drop={{ dropId: 'd1', name: 'Holiday pies', pickupDate: '2026-12-19' }} />} />
          </Route>
        </Routes>
      </MemoryRouter>,
      { colorScheme, accent: '#2255aa' },
    );
    const paper = await sheet();
    expect(within(paper).getByText(/Holiday pies · Fri, Dec 18 – Sun, Dec 20 · Paid/)).toBeInTheDocument();
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(sentRequests(shop).filter((r) => r.action === 'reports.orders').map((r) => r.payload)).toEqual([{ dropId: 'd1' }]);
  });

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
    expect(within(paper).getByText('3 orders · $0.00 balance due')).toBeInTheDocument();
    expect(within(paper).getByText(/Sat, Dec 19 – Sun, Dec 20 · Paid/)).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'reports.orders')).toMatchObject({
      payload: { from: '2026-12-19', to: '2026-12-20' },
      token: SESSION_TOKEN,
    });
  });

  it('lists an add-on indented just under its good (ADDON-01)', async () => {
    const withAddOn = orders.map((order) =>
      order.orderId === 'A'
        ? { ...order, lines: [...order.lines, { goodId: 'gift', goodName: 'Gift box', variant: '', qty: 2, unitPrice: 200, itemNote: '', addOnFor: 1 }] }
        : order,
    );
    stubShop({ 'reports.orders': ok({ orders: withAddOn, problems: [] }), ping: PING });
    renderScreen();
    const paper = await sheet();
    const addOn = within(paper).getByText('+ 2 × Gift box');
    expect(addOn).toHaveClass('bd-addon-item');
    const first = orders.find((order) => order.orderId === 'A')?.lines[0];
    expect(addOn.previousElementSibling?.textContent).toContain(`${first?.qty} × ${first?.goodName}`);
  });

  it('keeps unpaid requests out, and hides balances, phones and day headings when switched off', async () => {
    stubShop({ 'reports.orders': ok({ orders, problems: [] }), ping: PING });
    renderScreen();
    const paper = await sheet();
    expect(screen.queryByRole('switch', { name: 'Include requests' })).not.toBeInTheDocument();
    expect(within(paper).getByText('3 orders · $0.00 balance due')).toBeInTheDocument();
    expect(within(paper).queryByText('Sam Webb')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Balance due' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Group by day' }));
    expect(within(paper).getByText('3 orders')).toBeInTheDocument();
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

  it('explains when the Home Screen app does not open the print sheet (PRINT-FIX-01)', async () => {
    stubShop({ 'reports.orders': ok({ orders, problems: [] }), ping: PING });
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: query === '(display-mode: standalone)', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    vi.spyOn(window, 'print').mockImplementation(() => undefined);
    renderScreen();
    await sheet();
    await userEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(await screen.findByText('Your iPhone didn’t open the print sheet', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText(/or use Download CSV\.$/)).toBeInTheDocument();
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

const goodsList = {
  goods: seed.goods.map((good, index) => ({
    ...good,
    description: '',
    allergens: '',
    internalNotes: '',
    instantInvoice: false,
    allowInspirationPhotos: false,
    featured: false,
    sort: index + 1,
    imageUrl: '',
    imageFileId: '',
    recipeDocId: '',
    recipeUrl: '',
    yieldQty: null,
    yieldUnit: '',
  })),
  ingredients: [],
  categories: seed.categories.map(({ categoryId, name }) => ({ categoryId, name })),
};

const bakeSheet = () => screen.findByRole('article', { name: 'Bake List' });
const openBakeList = () => userEvent.click(screen.getByRole('radio', { name: 'Bake List' }));
const rowText = (paper: HTMLElement, name: string) =>
  within(paper)
    .getAllByRole('row')
    .filter((row) => row.textContent?.startsWith(name))
    .map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent));

describe('PrintScreen: Bake List (P4-T01)', () => {
  it.each(['light', 'dark'] as const)('splits the range by day with no repeated total, in %s mode', async (colorScheme) => {
    stubShop({ 'reports.orders': ok({ orders, problems: [] }), 'goods.list': ok(goodsList), ping: PING });
    renderScreen(undefined, { colorScheme, accent: '#2255aa' });
    await sheet();
    await openBakeList();
    const paper = await bakeSheet();
    expect(within(paper).getByText('Sat, Dec 19')).toBeInTheDocument();
    expect(within(paper).getByText('Sun, Dec 20')).toBeInTheDocument();
    expect(within(paper).queryByText(/^Total for/)).not.toBeInTheDocument();
    expect(rowText(paper, 'Chocolate Chip Cookies')).toEqual([['Chocolate Chip Cookies', '3', '2']]);
    expect(rowText(paper, 'Sourdough Loaf, Flavor: Rosemary')).toEqual([['Sourdough Loaf, Flavor: Rosemary', '6', '1']]);
    expect(within(paper).getAllByRole('row')[0]?.textContent).toBe('ItemQtyOrders');
    expect(screen.queryByRole('switch', { name: 'Pieces' })).not.toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Open Orders sheet' })).not.toBeInTheDocument();
  });

  it('bakes what goes in a box and lists the box under Boxes to pack (BOX-01)', async () => {
    const goods = [...goodsList.goods, { ...goodsList.goods[0]!, goodId: 'box', name: 'Cookie Box', kind: 'box' as const, unitLabel: 'box' }];
    const boxContents = [{ boxId: 'box', lineNo: 1, goodId: 'snick', qty: 3 }];
    const boxed = orders.map((order) =>
      order.orderId === 'A'
        ? { ...order, lines: [...order.lines, { goodId: 'box', goodName: 'Cookie Box', variant: '', qty: 2, unitPrice: 2400, itemNote: '' }] }
        : order,
    );
    stubShop({ 'reports.orders': ok({ orders: boxed, problems: [] }), 'goods.list': ok({ ...goodsList, goods, boxContents }), ping: PING });
    renderScreen('/admin/print?from=2026-12-19&to=2026-12-19');
    await sheet();
    await openBakeList();
    const paper = await bakeSheet();
    const bake = within(paper).getByRole('table', { name: 'To bake' });
    expect(rowText(bake, 'Snickerdoodle Cookies')).toEqual([['Snickerdoodle Cookies', '7', '2']]);
    expect(within(bake).queryByText('Cookie Box')).not.toBeInTheDocument();
    const pack = within(paper).getByRole('table', { name: 'Boxes to pack' });
    expect(rowText(pack, 'Cookie Box')).toEqual([['Cookie BoxEach box: 3 × Snickerdoodle Cookies', '2', '1']]);
  });

  it('adds requests, and hides columns and the day split when switched off', async () => {
    stubShop({ 'reports.orders': ok({ orders, problems: [] }), 'goods.list': ok(goodsList), ping: PING });
    renderScreen();
    await sheet();
    await openBakeList();
    const paper = await bakeSheet();
    expect(screen.queryByRole('switch', { name: 'Include requests' })).not.toBeInTheDocument();
    expect(rowText(paper, 'Snickerdoodle Cookies').at(-1)).toEqual(['Snickerdoodle Cookies', '1', '1']);
    await userEvent.click(screen.getByRole('switch', { name: 'Split by day' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Order count' }));
    expect(within(paper).queryByText('Sat, Dec 19')).not.toBeInTheDocument();
    expect(rowText(paper, 'Snickerdoodle Cookies')).toEqual([['Snickerdoodle Cookies', '1']]);
  });

  it('shows item notes only when asked', async () => {
    const noted = orders.map((order) =>
      order.orderId === 'A' ? { ...order, lines: order.lines.map((line) => ({ ...line, itemNote: 'Extra crispy' })) } : order,
    );
    stubShop({ 'reports.orders': ok({ orders: noted, problems: [] }), 'goods.list': ok(goodsList), ping: PING });
    renderScreen('/admin/print?from=2026-12-19&to=2026-12-19');
    await sheet();
    await openBakeList();
    const paper = await bakeSheet();
    expect(screen.queryByRole('switch', { name: 'Split by day' })).not.toBeInTheDocument();
    expect(within(paper).queryByText('Extra crispy')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Item notes' }));
    expect(within(paper).getAllByText('Extra crispy')).toHaveLength(2);
  });

  it('downloads the Bake List as a CSV', async () => {
    stubShop({ 'reports.orders': ok({ orders, problems: [] }), 'goods.list': ok(goodsList), ping: PING });
    const createUrl = vi.fn<(blob: Blob) => string>(() => 'blob:csv');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderScreen();
    await sheet();
    await openBakeList();
    await bakeSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    const text = await createUrl.mock.calls[0]?.[0].text();
    expect(text?.split('\r\n')[0]).toBe('Day,Item,Qty,Orders');
    expect(text).toContain('2026-12-19,Chocolate Chip Cookies,3,2');
    expect(text).not.toContain('Total,');
  });

  it('says so when nothing is due', async () => {
    stubShop({ 'reports.orders': ok({ orders: [], problems: [] }), 'goods.list': ok(goodsList), ping: PING });
    renderScreen('/admin/print');
    await screen.findByText('No orders are due in these dates.');
    await openBakeList();
    expect(await screen.findByText('Nothing to bake in these dates.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled();
  });

  it("explains when the goods can't load", async () => {
    stubShop({ 'reports.orders': ok({ orders, problems: [] }), 'goods.list': fail('NOT_FOUND', 'This shop does not know that action.'), ping: PING });
    renderScreen();
    await sheet();
    await openBakeList();
    // The goods list retries once before giving up.
    expect(await screen.findByText('Couldn’t load your goods', {}, { timeout: 4000 })).toBeInTheDocument();
  });
});
