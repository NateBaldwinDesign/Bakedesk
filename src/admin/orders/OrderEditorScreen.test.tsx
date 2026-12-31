import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notifications } from '@mantine/notifications';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { addGoods } from '../../../tests/goodsPicker';
import { fail, ok, SESSION_TOKEN, sentRequests, stubShop } from '../../../tests/fakeShop';
import { editorDataSchema, type EditorData, type OrderDetail } from '../../logic/orderContracts';
import { signedInShop } from '../../../apps-script/src/testEnv';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { OrderEditorScreen } from './OrderEditorScreen';

const SHOP = `AKfycb${'e'.repeat(60)}`;

const editorData = (changes: Partial<EditorData> = {}): EditorData => ({
  today: '2026-11-30',
  goods: [
    {
      goodId: 'choc',
      name: 'Chocolate Chip',
      categoryId: '',
      status: 'Active',
      sellable: true,
      priceType: 'fixed',
      price: 1800,
      unitLabel: 'dozen',
      piecesPerUnit: null,
      minQty: null,
      maxQty: null,
      qtyStep: null,
      availableDates: [],
      availableWeekdays: [],
      stockMode: 'none',
      stock: null,
    },
  ],
  adjustments: [{ adjId: 'tax', name: 'Sales tax', kind: 'tax', mode: 'percent', amount: 10, taxable: false, autoApply: true }],
  questions: [{ questionId: 'q1', label: 'Allergies?', type: 'text', options: [], required: false, scope: 'all', scopeIds: [] }],
  customers: [{ customerId: 'cus_1', name: 'Ada Baker', email: 'ada@example.com', phone: '555-0100' }],
  deposit: { mode: 'percent', value: 50 },
  rules: { paused: false, leadTimeDays: 3, maxOrdersPerDay: 5, bookingHorizonMonths: 3, blockedDates: [] },
  dateCounts: {},
  problems: [],
  addOns: [],
  addOnOptions: {},
  ...changes,
});

const pies = { dropId: 'd1', name: 'Holiday pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-11-28', closesOn: '2026-12-05', goods: [], ended: false, photoUrl: '', colors: null, ordered: {} };
const dropsList = ok({ drops: [pies, { ...pies, dropId: 'd2', name: 'Spring bread', pickupDate: '2027-03-06' }], today: '2026-11-30' });

const savedOrder = {
  orderId: 'o1',
  orderNumber: '2026-0007',
  dropId: 'd1',
  status: 'Confirmed',
  source: 'manual',
  customerName: 'Grace Hopper',
  customerEmail: '',
  customerPhone: '',
  dueDate: '2026-12-12',
  dueTime: '09:30',
  fulfillment: 'pickup',
  address: '',
  answers: [],
  customerNotes: '',
  internalNotes: 'Blue box',
  photoUrls: [],
  lines: [{ lineNo: 1, goodId: 'choc', goodName: 'Chocolate Chip', variant: '', qty: 3, unitPrice: 1800, lineTotal: 5400, itemNote: '' }],
  subtotal: 5400,
  adjustments: [],
  total: 5400,
  depositRequired: 2700,
  amountPaid: 0,
  balanceDue: 5400,
  payments: [],
  invoiceSentAt: '',
  customerMarkedPaidAt: '',
  canceledByCustomerAt: '',
  invoiceToken: '',
  needsReminder: [],
} satisfies OrderDetail;
const sentOrder = { ...savedOrder, customerEmail: 'grace@example.com', invoiceSentAt: '2026-12-01T10:00:00Z' };

function renderScreen(path: string, options: Parameters<typeof renderWithProviders>[1] = {}) {
  return renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/orders/new" element={<OrderEditorScreen />} />
          <Route path="/admin/order/edit" element={<OrderEditorScreen />} />
          <Route path="/admin/order" element={<p>Order page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );
}

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => {
  saveQueue.clear(SHOP);
  notifications.clean();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('OrderEditorScreen', () => {
  it.each(['light', 'dark'] as const)('shows photos and requires explicit options on separate new lines (%s)', async (colorScheme) => {
    const editor = editorData();
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Goods', [{ good_id: 'choc', name: 'Chocolate Chip', price: '18' }]);
    expect(call('goods.save', { good: { goodId: 'choc', name: 'Chocolate Chip', price: 1800, options: ['Round', 'Square'] } }).ok).toBe(true);
    env.tabs.updateCells('Goods', 0, { image_url: `https://drive.google.com/thumbnail?id=${'a'.repeat(30)}&sz=w1000` });
    const reply = call('orders.editorData', {});
    if (!reply.ok) throw new Error(reply.error.message);
    editor.goods = editorDataSchema.parse(reply.data).goods;
    const shop = stubShop({
      'orders.editorData': ok(editor), 'drops.list': dropsList,
      'orders.save': ok({ saved: true, orderId: 'new1', orderNumber: '2026-0001', warnings: [] }),
    });
    renderScreen('/admin/orders/new?drop=d1', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/^Name/, { selector: 'input' }), 'Ada Baker');
    await addGoods(user, ['Chocolate Chip']);
    expect(screen.getByRole('img', { name: 'Chocolate Chip' })).toHaveAttribute('src', expect.stringContaining('&sz=w200'));
    const option = screen.getByRole('combobox', { name: /Option for Chocolate Chip/ });
    expect(option).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('Choose an option.')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'orders.save')).toBe(false);
    await user.selectOptions(option, 'Round');
    await addGoods(user, ['Chocolate Chip']);
    const second = screen.getAllByRole('combobox', { name: /Option for Chocolate Chip/ })[1]!;
    expect(second).toHaveValue('');
    await user.selectOptions(second, 'Square');
    await user.click(screen.getByRole('switch', { name: /^Email the customer their order/ }));
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({
      lines: [
        expect.objectContaining({ goodId: 'choc', option: 'Round', variant: '' }),
        expect.objectContaining({ goodId: 'choc', option: 'Square', variant: '' }),
      ],
    }));
    // Options need the script's check, so this new order waits for the Sheet and gets the script's ID (D-215).
    expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).not.toHaveProperty('isNew');
    expect(await screen.findByText('Order 2026-0001 saved')).toBeInTheDocument();
  });

  it.each(['good', 'box'] as const)('shows the existing missing-photo placeholder for a %s but not custom items', async (kind) => {
    const editor = editorData();
    editor.goods[0] = { ...editor.goods[0]!, kind };
    stubShop({ 'orders.editorData': ok(editor), 'orders.get': ok(savedOrder) });
    const { container } = renderScreen('/admin/order/edit?id=o1');
    await screen.findByRole('button', { name: 'Remove Chocolate Chip' });
    expect(container.querySelector(`[data-stand-in="${kind === 'box' ? 'box' : 'bakery'}"]`)).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Option for/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add a custom item' }));
    expect(container.querySelectorAll('[data-stand-in]')).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: 'Item name' })).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('lets the baker change a saved option without changing the good (%s)', async (colorScheme) => {
    const editor = editorData();
    editor.goods[0] = { ...editor.goods[0]!, options: ['Round', 'Square'] };
    const shop = stubShop({
      'orders.editorData': ok(editor),
      'orders.get': ok({ ...savedOrder, lines: [{ ...savedOrder.lines[0]!, variant: 'Option: Round' }] }),
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [] }),
    });
    renderScreen('/admin/order/edit?id=o1', { colorScheme, accent: '#2255aa' });
    const picker = await screen.findByRole('combobox', { name: 'Option for Chocolate Chip' });
    expect(screen.getByText('Option: Round')).toBeInTheDocument();
    await userEvent.selectOptions(picker, 'Square');
    await userEvent.click(screen.getByRole('button', { name: 'Save order' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({
      lines: [expect.objectContaining({ goodId: 'choc', option: 'Square', variant: '' })],
    }));
  });

  it('preserves the saved payment deadline when pickup changes, and sends an explicitly edited deadline', async () => {
    const shop = stubShop({
      'orders.editorData': ok(editorData()),
      'orders.get': ok({ ...savedOrder, paymentDueDate: '2026-12-09' }),
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [] }),
    });
    renderScreen('/admin/order/edit?id=o1');
    const user = userEvent.setup();
    const deadline = await screen.findByLabelText('Payment deadline');
    expect(deadline).toHaveValue('2026-12-09');
    await user.clear(screen.getByLabelText(/^Due date/));
    await user.type(screen.getByLabelText(/^Due date/), '2026-12-13');
    expect(deadline).toHaveValue('2026-12-09');
    await user.clear(deadline);
    await user.type(deadline, '2026-12-10');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({
      orderId: 'o1', dueDate: '2026-12-13', paymentDueDate: '2026-12-10',
    }));
  });

  it.each(['light', 'dark'] as const)('adds an order with live totals, then saves anyway after a warning (%s)', async (colorScheme) => {
    const shop = stubShop({
      'orders.editorData': ok(editorData()),
      'drops.list': dropsList,
      'orders.save': ok({ saved: true, orderId: 'new1', orderNumber: '2026-0001', warnings: [] }),
    });
    renderScreen('/admin/orders/new?drop=d1', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'New order' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Orders' })).toHaveAttribute('href', '/admin/orders');
    expect(screen.getByLabelText(/^Drop/)).toHaveValue('d1');
    expect(screen.getByLabelText(/^Due date/)).toHaveValue('2026-12-07');
    expect(screen.getByRole('button', { name: 'Save order' })).toBeDisabled();

    await user.type(screen.getByLabelText(/^Phone/, { selector: 'input' }), '555 0100');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(screen.getByText('Add the customer’s name')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'orders.save')).toBe(false);

    await user.type(screen.getByLabelText(/^Name/, { selector: 'input' }), 'Ada Baker');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveValue('ada@example.com');

    await user.clear(screen.getByLabelText(/^Due date/));
    await user.type(screen.getByLabelText(/^Due date/), '2026-12-01');
    expect(screen.getByText(/sooner than your lead time of 3 days\. You can still save it\./)).toBeInTheDocument();

    await addGoods(user, ['Chocolate Chip']);
    const totals = screen.getByRole('region', { name: 'Totals' });
    expect(within(totals).getByText('$19.80')).toBeInTheDocument();
    expect(within(totals).queryByText('Deposit needed')).not.toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Allergies?' }), 'Nuts');
    const paid = screen.getByRole('radiogroup', { name: 'Payment so far' });
    expect(within(paid).getByRole('radio', { name: /Nothing yet/ })).toBeChecked();
    expect(screen.queryByLabelText('Paid by')).not.toBeInTheDocument();
    expect(within(paid).queryByRole('radio', { name: /Deposit paid/ })).not.toBeInTheDocument();
    await user.click(within(paid).getByRole('radio', { name: /Paid in full/ }));
    await user.selectOptions(screen.getByLabelText('Paid by'), 'Cash App');
    // A new order emails the customer their order by default, after asking (ORDER-EMAIL-01).
    expect(screen.getByRole('switch', { name: /^Email the customer their order/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    const ask = await screen.findByRole('dialog', { name: 'Send the customer an email?' });
    expect(within(ask).getByText(/email their order details to Ada Baker at ada@example\.com/)).toBeInTheDocument();
    await user.click(within(ask).getByRole('button', { name: 'Send email and save' }));
    // The phone checks the shop's rules itself, so the warning shows before anything is sent (D-215).
    expect(await screen.findByText('This order breaks your shop’s rules')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'orders.save')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Save anyway' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Send the customer an email?' })).getByRole('button', { name: 'Save without email' }));
    expect(await screen.findByText('Order page')).toBeInTheDocument();
    expect(await screen.findByText('Order for Ada Baker saved.')).toBeInTheDocument();

    await waitFor(() => expect(sentRequests(shop).filter((request) => request.action === 'orders.save')).toHaveLength(1));
    const saves = sentRequests(shop).filter((request) => request.action === 'orders.save');
    expect(saves[0]?.payload).toMatchObject({ override: true, email: false, isNew: true, orderId: expect.stringMatching(/^ord_[a-z0-9]{10}$/) });
    expect(saves[0]?.payload).toMatchObject({
      dropId: 'd1',
      customer: { name: 'Ada Baker', email: 'ada@example.com', phone: '555-0100' },
      dueDate: '2026-12-01',
      lines: [{ goodId: 'choc', qty: 1, unitPrice: null }],
      answers: [{ label: 'Allergies?', value: 'Nuts' }],
      adjustmentIds: ['tax'],
      paidSoFar: 'full',
      paidMethod: 'cashapp',
    });
  });

  it('makes a new order pick its drop, which starts the due date on pickup day', async () => {
    const shop = stubShop({ 'orders.editorData': ok(editorData()), 'drops.list': dropsList });
    renderScreen('/admin/orders/new');
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { name: 'New order' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Orders' })).toHaveAttribute('href', '/admin/orders');
    await user.type(screen.getByLabelText(/^Name/, { selector: 'input' }), 'Ada Baker');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(screen.getByText('Choose a drop, or No drop')).toBeInTheDocument();
    expect(sentRequests(shop).some((request) => request.action === 'orders.save')).toBe(false);

    await user.selectOptions(screen.getByLabelText(/^Drop/), 'Spring bread (pickup Sat, Mar 6)');
    expect(screen.getByLabelText(/^Due date/)).toHaveValue('2027-03-06');
  });

  it('adds a one-off order with no drop and a Hidden good (ORDER-ONEOFF-01)', async () => {
    const editor = editorData();
    editor.goods = [...editor.goods, { ...(editor.goods[0] as EditorData['goods'][number]), goodId: 'pretzel', name: 'Pretzels', status: 'Hidden', sellable: false }];
    const shop = stubShop({
      'orders.editorData': ok(editor),
      'drops.list': dropsList,
      'orders.save': ok({ saved: true, orderId: 'o9', orderNumber: '2026-0009', warnings: [] }),
    });
    renderScreen('/admin/orders/new');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/^Name/, { selector: 'input' }), 'Ada Baker');
    await user.selectOptions(screen.getByLabelText(/^Drop/), 'No drop (one-off order)');
    expect(screen.getByLabelText(/^Due date/)).toHaveValue('');
    await user.type(screen.getByLabelText(/^Due date/), '2026-12-20');
    await addGoods(user, ['Pretzels · Hidden']);
    await user.click(screen.getByRole('switch', { name: /^Email the customer their order/ }));
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('Order page')).toBeInTheDocument();
    expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({
      dropId: null,
      dueDate: '2026-12-20',
      lines: [{ goodId: 'pretzel' }],
    });
  });

  it('moves an order out of its drop and waits for the Sheet (ORDER-ONEOFF-01)', async () => {
    const shop = stubShop({
      'orders.editorData': ok(editorData()),
      'orders.get': ok(savedOrder),
      'drops.list': dropsList,
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [] }),
    });
    renderScreen('/admin/order/edit?id=o1');
    const user = userEvent.setup();
    const drop = await screen.findByLabelText(/^Drop/);
    await waitFor(() => expect(screen.getByRole('option', { name: 'Holiday pies (pickup Mon, Dec 7)' })).toBeInTheDocument());
    expect(drop).toHaveValue('d1');
    await user.selectOptions(drop, 'No drop (one-off order)');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('Order page')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toHaveLength(0);
    expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({ orderId: 'o1', dropId: null });
  });

  it('edits an existing order with its values filled in', async () => {
    const shop = stubShop({
      'orders.editorData': ok(editorData()),
      'orders.get': ok(savedOrder),
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [] }),
    });
    renderScreen('/admin/order/edit?id=o1');
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Edit order 2026-0007' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the order' })).toHaveAttribute('href', '/admin/order?id=o1');
    expect(screen.getByLabelText(/^Name/, { selector: 'input' })).toHaveValue('Grace Hopper');
    expect(screen.getByRole('textbox', { name: 'Quantity' })).toHaveValue('3');
    expect(screen.queryByRole('radiogroup', { name: 'Payment so far' })).not.toBeInTheDocument();
    // An unchanged date isn't warned about again.
    expect(screen.queryByText(/You can still save it/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove Chocolate Chip' }));
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(screen.getByText('Add at least one item')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add a custom item' }));
    await user.type(screen.getByRole('textbox', { name: 'Item name' }), 'Gift box');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    // The edit saves at once and the save list sends it (D-134).
    expect(await screen.findByText('Order page')).toBeInTheDocument();
    expect(screen.getByText('Order 2026-0007 saved')).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({
        orderId: 'o1',
        lines: [{ goodId: null, name: 'Gift box', qty: 1, unitPrice: null }],
        internalNotes: 'Blue box',
        override: false,
        email: false,
      }),
    );
  });

  it('saves an edit while offline and holds it to send later', async () => {
    const shop = stubShop({ 'orders.editorData': ok(editorData()), 'orders.get': ok(savedOrder) });
    renderScreen('/admin/order/edit?id=o1');
    const user = userEvent.setup();
    const name = await screen.findByLabelText(/^Name/, { selector: 'input' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.type(name, ' Jr');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('Order page')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toHaveLength(1);
    expect(sentRequests(shop).some((request) => request.action === 'orders.save')).toBe(false);
  });

  it('warns before saving an edit that breaks the shop’s rules, then saves anyway', async () => {
    const shop = stubShop({
      'orders.editorData': ok(editorData()),
      'orders.get': ok(savedOrder),
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [] }),
    });
    renderScreen('/admin/order/edit?id=o1');
    const user = userEvent.setup();
    const due = await screen.findByLabelText(/Due date/);
    await user.clear(due);
    await user.type(due, '2026-12-01');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('This order breaks your shop’s rules')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toHaveLength(0);
    expect(sentRequests(shop).some((request) => request.action === 'orders.save')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Save anyway' }));
    expect(await screen.findByText('Order page')).toBeInTheDocument();
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({ dueDate: '2026-12-01', override: true }),
    );
  });

  it('shows a question for certain goods once one of them is in the order (P5-T02)', async () => {
    const flavor = { questionId: 'q2', label: 'Cookie size', type: 'text' as const, options: [], required: false, scope: 'good' as const, scopeIds: ['choc'] };
    stubShop({ 'orders.editorData': ok(editorData({ questions: [flavor] })), 'drops.list': dropsList });
    renderScreen('/admin/orders/new');
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { name: 'New order' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Cookie size' })).not.toBeInTheDocument();
    await addGoods(user, ['Chocolate Chip']);
    expect(screen.getByRole('textbox', { name: 'Cookie size' })).toBeInTheDocument();
  });

  it('shows the shop’s error when saving fails, keeping what was typed', async () => {
    // Emailing the updated invoice waits for the Sheet, so its error shows here.
    stubShop({ 'orders.editorData': ok(editorData()), 'orders.get': ok(sentOrder), 'orders.save': fail('BAD_REQUEST', 'Item 1 isn’t in your Goods tab.') });
    renderScreen('/admin/order/edit?id=o1');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/^Name/, { selector: 'input' }), ' Jr');
    await changeQuantity(user, '5');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    await user.click(await screen.findByRole('button', { name: 'Send email and save' }));
    expect(await screen.findByText('Item 1 isn’t in your Goods tab.', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/, { selector: 'input' })).toHaveValue('Grace Hopper Jr');
  });

  it('says when the order is not found, and offers Try again for other errors', async () => {
    stubShop({ 'orders.editorData': ok(editorData()), 'orders.get': fail('NOT_FOUND', 'No order o1.') });
    renderScreen('/admin/order/edit?id=o1');
    expect(await screen.findByText('Order not found')).toBeInTheDocument();
  });

  it('offers Try again when the form data can’t load', async () => {
    stubShop({ 'orders.editorData': fail('SERVER', 'The Goods tab is missing.') });
    renderScreen('/admin/orders/new');
    expect(await screen.findByText('The Goods tab is missing.', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('notes Sheet rows it couldn’t read and an empty Goods tab', async () => {
    stubShop({ 'orders.editorData': ok(editorData({ goods: [], problems: ['Goods: row 3 has a price BakeDesk can’t read.'] })), 'drops.list': dropsList });
    renderScreen('/admin/orders/new');
    expect(await screen.findByText('Goods: row 3 has a price BakeDesk can’t read.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add goods: No goods in your Goods tab yet' })).toBeDisabled();
  });
});

async function changeQuantity(user: ReturnType<typeof userEvent.setup>, qty: string) {
  const quantity = screen.getByRole('textbox', { name: 'Quantity' });
  await user.clear(quantity);
  await user.type(quantity, qty);
}

describe('OrderEditorScreen updated invoice email (OR-04)', () => {
  const sent = sentOrder;

  it.each(['light', 'dark'] as const)('emails the updated invoice after editing a sent order, unless switched off (%s)', async (colorScheme) => {
    const shop = stubShop({
      'orders.editorData': ok(editorData()),
      'orders.get': ok(sent),
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [], email: 'sent' }),
    });
    renderScreen('/admin/order/edit?id=o1', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();
    const toggle = await screen.findByRole('switch', { name: /^Email the customer the updated invoice/ });
    expect(toggle).toBeChecked();
    await changeQuantity(user, '5');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    const ask = await screen.findByRole('dialog', { name: 'Send the customer an email?' });
    expect(within(ask).getByText(/email the updated invoice to Grace Hopper at grace@example\.com/)).toBeInTheDocument();
    await user.click(within(ask).getByRole('button', { name: 'Send email and save' }));
    expect(await screen.findByText('Order 2026-0007 saved. Emailed the updated invoice to the customer.')).toBeInTheDocument();
    expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({
      email: true,
      siteUrl: `${window.location.origin}${window.location.pathname}`,
    });
  });

  it('sends no email and asks nothing when switched off', async () => {
    const shop = stubShop({
      'orders.editorData': ok(editorData()),
      'orders.get': ok(sent),
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [], email: 'off' }),
    });
    renderScreen('/admin/order/edit?id=o1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('switch', { name: /^Email the customer the updated invoice/ }));
    await changeQuantity(user, '5');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('Order page')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Send the customer an email?' })).not.toBeInTheDocument();
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({ email: false }));
  });

  it('offers the email even before the invoice was sent, and Cancel goes back without saving (ORDER-EMAIL-01)', async () => {
    const shop = stubShop({ 'orders.editorData': ok(editorData()), 'orders.get': ok({ ...sent, invoiceSentAt: '' }) });
    renderScreen('/admin/order/edit?id=o1');
    const user = userEvent.setup();
    expect(await screen.findByRole('switch', { name: /^Email the customer the updated invoice/ })).toBeChecked();
    await changeQuantity(user, '5');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Send the customer an email?' })).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Send the customer an email?' })).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Edit order 2026-0007' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Quantity' })).toHaveValue('5');
    expect(sentRequests(shop).some((request) => request.action === 'orders.save')).toBe(false);
  });

  it('says no email went out when nothing the customer sees changed', async () => {
    stubShop({
      'orders.editorData': ok(editorData()),
      'orders.get': ok(sent),
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [], email: 'off' }),
    });
    renderScreen('/admin/order/edit?id=o1');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/^Name/, { selector: 'input' }), ' Jr');
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('Order 2026-0007 saved. No email sent: nothing the customer sees changed.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Send the customer an email?' })).not.toBeInTheDocument();
  });
});

describe('Add-ons on an order (ADDON-01)', () => {
  it.each(['light', 'dark'] as const)('ticks an add-on on a good, charging it for each one, in %s mode', async (colorScheme) => {
    const shop = stubShop({
      'orders.editorData': ok(
        editorData({
          adjustments: [],
          addOns: [
            { addOnId: 'gift', name: 'Gift box', price: 200, status: 'Active' },
            { addOnId: 'card', name: 'Card', price: 0, status: 'Active' },
          ],
          addOnOptions: { choc: ['gift', 'card'] },
        }),
      ),
      'orders.get': ok(savedOrder),
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [] }),
    });
    renderScreen('/admin/order/edit?id=o1', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();

    const addOns = await screen.findByRole('group', { name: 'Add-ons' });
    expect(within(addOns).getByRole('checkbox', { name: '+ Gift box' })).not.toBeChecked();
    expect(within(addOns).getByText('$2.00 each')).toBeInTheDocument();
    expect(within(addOns).getByText('Free')).toBeInTheDocument();
    await user.click(within(addOns).getByRole('checkbox', { name: '+ Gift box' }));
    expect(screen.getAllByText('$60.00').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    await waitFor(() =>
      expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({
        lines: [{ goodId: 'choc', qty: 3, addOnIds: ['gift'] }],
      }),
    );
  });

  it('has no add-ons choice on a good that offers none', async () => {
    stubShop({ 'orders.editorData': ok(editorData()), 'orders.get': ok(savedOrder) });
    renderScreen('/admin/order/edit?id=o1');
    expect(await screen.findByRole('textbox', { name: 'Quantity' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Add-ons' })).not.toBeInTheDocument();
  });
});

describe('Delivery fee on an order (DELIVERY-01)', () => {
  it.each(['light', 'dark'] as const)('fills in the drop’s usual fee and lets the baker change it (%s)', async (colorScheme) => {
    const shop = stubShop({
      'orders.editorData': ok(editorData({ deliveryFees: { shop: 500, drops: { d1: 900 } } })),
      'drops.list': dropsList,
      'orders.get': ok(savedOrder),
      'orders.save': ok({ saved: true, orderId: 'o1', orderNumber: '2026-0007', warnings: [] }),
    });
    renderScreen('/admin/order/edit?id=o1', { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: 'Delivery' }));
    const fee = screen.getByRole('textbox', { name: /^Delivery fee/ });
    expect(fee).toHaveValue('$9');
    expect(screen.getByText('This isn’t checked against your delivery area or daily limit.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Delivery address/), '9 Elm Rd');
    await user.clear(fee);
    await user.type(fee, '4');
    expect(within(screen.getByRole('region', { name: 'Totals' })).getByText('$4.00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    await waitFor(() => expect(sentRequests(shop).find((request) => request.action === 'orders.save')?.payload).toMatchObject({ fulfillment: 'delivery', address: '9 Elm Rd', deliveryFee: 400 }));
  });
});
