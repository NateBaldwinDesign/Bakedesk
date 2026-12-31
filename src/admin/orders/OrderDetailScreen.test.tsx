import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { todayDate } from '../../components/dates/formatDate';
import type { OrderDetail } from '../../logic/orderContracts';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { addDays } from '../../logic/availability';
import { customerLink, manualReminderText, OrderDetailScreen, reminderText } from './OrderDetailScreen';

const SHOP = `AKfycb${'f'.repeat(60)}`;
const SITE_URL = `${window.location.origin}${window.location.pathname}`;

const detail = (changes: Partial<OrderDetail> = {}): OrderDetail => ({
  orderId: 'o1',
  orderNumber: '1001',
  dropId: '',
  status: 'Request',
  source: 'storefront',
  customerName: 'Ada Baker',
  customerEmail: 'ada@example.com',
  customerPhone: '(555) 010-0100',
  dueDate: '2026-12-24',
  dueTime: '09:00',
  fulfillment: 'delivery',
  address: '12 Oak Lane',
  answers: [{ label: 'Allergies?', value: 'Peanuts' }],
  customerNotes: 'Please write Happy Birthday.',
  internalNotes: 'Use the blue box.',
  photoUrls: ['https://example.com/one.jpg', 'https://example.com/two.jpg'],
  lines: [
    { lineNo: 1, goodId: 'choc', goodName: 'Chocolate Chip', variant: 'Dozen', qty: 2, unitPrice: 1800, lineTotal: 3600, itemNote: 'Extra chips' },
  ],
  subtotal: 3600,
  adjustments: [{ name: 'Holiday discount', kind: 'discount', amount: -600 }],
  total: 3000,
  depositRequired: 1500,
  amountPaid: 1000,
  balanceDue: 2000,
  payments: [{ paymentId: 'p1', date: '2026-12-01', amount: 1000, method: 'Venmo', note: 'Thanks!' }],
  invoiceSentAt: '2026-12-01T10:00:00Z',
  paymentDueDate: '2026-12-21',
  customerMarkedPaidAt: '2026-12-02 10:00',
  canceledByCustomerAt: '',
  invoiceToken: 'T'.repeat(32),
  needsReminder: [],
  ...changes,
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/order?id=o1']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/order" element={<OrderDetailScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('OrderDetailScreen', () => {
  it.each(['light', 'dark'] as const)('shows payment notes in Notes even without original order notes in %s mode', async (colorScheme) => {
    stubShop({ 'orders.get': ok(detail({ customerNotes: '', internalNotes: '' })) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    const notes = await screen.findByRole('region', { name: 'Notes' });
    expect(within(notes).getByText(/Your payment note.*December 1/)).toBeInTheDocument();
    expect(within(notes).getByText(/Thanks!/)).toBeInTheDocument();
    expect(within(await screen.findByRole('region', { name: 'Payments' })).getByText('Thanks!')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('keeps the overdue warning and actual balance beside an unverified claim in %s mode', async (colorScheme) => {
    stubShop({ 'orders.get': ok(detail({ paymentOverdue: true })) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByText('Payment overdue - check before canceling')).toBeInTheDocument();
    expect(screen.getByText(/\$20\.00 remains unverified/)).toBeInTheDocument();
    expect(screen.getByText('The customer says they sent payment')).toBeInTheDocument();
    expect(screen.getByText('Payment due Monday, December 21')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark complete' })).not.toBeInTheDocument();
  });

  it('says when a delivery has to be handed over, not left at the door (DELIVERY-01)', async () => {
    stubShop({ 'orders.get': ok(detail({ handOver: true })) });
    renderScreen();
    expect(within(await screen.findByRole('region', { name: 'Due' })).getByText('Hand to the customer in person')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('shows the whole order in %s mode', async (colorScheme) => {
    stubShop({ 'orders.get': ok(detail()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('heading', { name: 'Ada Baker' })).toBeInTheDocument();
    expect(screen.getByText('Request')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Orders' })).toHaveAttribute('href', '/admin/orders');
    expect(screen.getByText('The customer says they sent payment')).toBeInTheDocument();

    const customer = screen.getByRole('region', { name: 'Contact' });
    expect(within(customer).getByRole('link', { name: 'Call (555) 010-0100' })).toHaveAttribute('href', 'tel:5550100100');
    expect(within(customer).getByRole('link', { name: 'Text' })).toHaveAttribute('href', 'sms:5550100100');
    expect(within(customer).getByRole('link', { name: 'ada@example.com' })).toHaveAttribute('href', 'mailto:ada@example.com');

    const due = screen.getByRole('region', { name: 'Due' });
    expect(within(due).getByText('Thursday, December 24 at 9:00 AM')).toBeInTheDocument();
    expect(within(due).getByText('Delivery')).toBeInTheDocument();
    expect(within(due).getByText('12 Oak Lane')).toBeInTheDocument();

    const items = screen.getByRole('region', { name: 'Items' });
    expect(within(items).getByText('2 × Chocolate Chip (Dozen)')).toBeInTheDocument();
    expect(within(items).getByText('Extra chips')).toBeInTheDocument();

    const totals = screen.getByRole('region', { name: 'Totals' });
    expect(within(totals).getByText('−$6.00')).toBeInTheDocument();
    expect(within(totals).getByText('$30.00')).toBeInTheDocument();
    expect(within(totals).queryByText('Deposit needed')).not.toBeInTheDocument();
    expect(within(totals).getByText('$20.00')).toBeInTheDocument();

    expect(screen.getByText('Peanuts')).toBeInTheDocument();
    expect(screen.getByText('Please write Happy Birthday.')).toBeInTheDocument();
    const photos = screen.getByRole('region', { name: 'Inspiration photos' });
    expect(within(photos).getAllByRole('img')).toHaveLength(2);
    await userEvent.click(within(photos).getByRole('button', { name: 'Open photo 2 of 2' }));
    const zoomed = await screen.findByRole('dialog', { name: 'Photo 2 of 2' });
    expect(within(zoomed).getByRole('img')).toHaveAttribute('src', 'https://example.com/two.jpg');
    const payments = screen.getByRole('region', { name: 'Payments' });
    expect(within(payments).getByText('Tuesday, December 1 · Venmo')).toBeInTheDocument();
  });

  it('prints a receipt once a payment is recorded', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    stubShop({ 'orders.get': ok(detail()) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Print receipt' }));
    expect(print).toHaveBeenCalled();
    const paper = screen.getByRole('article', { name: 'Receipt' });
    expect(within(paper).getByText('Tuesday, December 1 · Venmo')).toBeInTheDocument();
    expect(within(paper).getByText('−$6.00')).toBeInTheDocument();
  });

  it('shows each add-on as its own line just under its good, on screen and on the receipt (ADDON-01)', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const lines: OrderDetail['lines'] = [
      { lineNo: 1, goodId: 'box', goodName: 'Cookie box', variant: '', qty: 3, unitPrice: 2000, lineTotal: 6000, itemNote: '' },
      { lineNo: 2, goodId: 'bread', goodName: 'Sourdough', variant: '', qty: 1, unitPrice: 1200, lineTotal: 1200, itemNote: '' },
      { lineNo: 3, goodId: 'gift', goodName: 'Gift box', variant: '', qty: 3, unitPrice: 200, lineTotal: 600, itemNote: '', addOnFor: 1 },
    ];
    stubShop({ 'orders.get': ok(detail({ lines })) });
    renderScreen();
    const items = await screen.findByRole('region', { name: 'Items' });
    expect(within(items).getAllByText(/ × /).map((text) => text.textContent)).toEqual(['3 × Cookie box', '+ 3 × Gift box', '1 × Sourdough']);
    await userEvent.click(screen.getByRole('button', { name: 'Print receipt' }));
    const paper = screen.getByRole('article', { name: 'Receipt' });
    const rows = within(paper).getAllByRole('row').map((row) => row.textContent);
    expect(rows.slice(1, 4)).toEqual(['3 × Cookie box$60.00', '+ 3 × Gift box$6.00', '1 × Sourdough$12.00']);
    expect(within(paper).getAllByRole('row')[2]).toHaveClass('bd-addon-line');
  });

  it('handles an unpriced pickup order with no items or payments', async () => {
    stubShop({
      'orders.get': ok(
        detail({ fulfillment: 'pickup', lines: [], subtotal: null, total: null, balanceDue: null, adjustments: [], payments: [], amountPaid: 0, customerMarkedPaidAt: '', answers: [], customerNotes: '', internalNotes: '', photoUrls: [] }),
      ),
    });
    renderScreen();
    expect(await screen.findByText('Pickup')).toBeInTheDocument();
    expect(screen.getByText('No items yet.')).toBeInTheDocument();
    expect(screen.getByText('No payments recorded yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Print receipt' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Not priced yet').length).toBeGreaterThan(0);
    expect(screen.queryByText('The customer says they sent payment')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Notes' })).not.toBeInTheDocument();
  });

  it('offers the customer link, and marks an order the customer canceled', async () => {
    stubShop({ 'orders.get': ok(detail({ status: 'Canceled', canceledByCustomerAt: '2026-12-02 10:00' })) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Copy customer link' })).toBeInTheDocument();
    expect(screen.getByText('Canceled by customer')).toBeInTheDocument();
    expect(customerLink('T'.repeat(32), 'https://baker.github.io/Bakedesk/')).toBe(
      `https://baker.github.io/Bakedesk/#/i/${'T'.repeat(32)}`,
    );
  });

  it('tags a finished order that still has money owed (BK-01)', async () => {
    stubShop({ 'orders.get': ok(detail({ status: 'Complete' })) });
    renderScreen();
    expect(await screen.findByText('Balance owed')).toBeInTheDocument();
  });

  it('offers Text the link with a ready-made message when the customer has a phone', async () => {
    stubShop({ 'orders.get': ok(detail()) });
    renderScreen();
    const text = await screen.findByRole('link', { name: 'Text the link' });
    const href = text.getAttribute('href') ?? '';
    expect(href.startsWith('sms:5550100100&body=')).toBe(true);
    const body = decodeURIComponent(href.split('&body=')[1] ?? '');
    expect(body).toBe(`Hi Ada Baker, here’s your order 1001: ${customerLink('T'.repeat(32))}`);
  });

  it('offers Text reminder when an order needs one, and marks it done when tapped', async () => {
    const mock = stubShop({ 'orders.get': ok(detail({ needsReminder: ['balance', 'pickup'] })), 'orders.markReminded': ok({ needsReminder: [] }) });
    renderScreen();
    expect(await screen.findByText('Needs reminder')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Text reminder' });
    const href = link.getAttribute('href') ?? '';
    expect(decodeURIComponent(href.split('&body=')[1] ?? '')).toBe(reminderText(detail({ needsReminder: ['balance', 'pickup'] })));
    link.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(link);
    expect(screen.queryByText('Needs reminder')).not.toBeInTheDocument();
    await waitFor(() => expect(sentRequests(mock).map((r) => r.action)).toContain('orders.markReminded'));
    expect(sentRequests(mock).find((r) => r.action === 'orders.markReminded')?.payload).toEqual({ orderId: 'o1' });
  });

  it('writes the reminder text with the day, the balance and the order link', () => {
    expect(reminderText(detail({ needsReminder: ['balance', 'pickup'] }))).toBe(
      `Hi Ada Baker, a reminder that your order 1001 is tomorrow, Thursday, December 24. Payment of $20.00 must be received by Monday, December 21. Unpaid orders will be canceled and cannot be fulfilled. Your order: ${customerLink('T'.repeat(32))}`,
    );
    expect(reminderText(detail({ needsReminder: ['balance'], invoiceToken: '' }))).toBe(
      'Hi Ada Baker, a reminder that your order 1001 is on Thursday, December 24. Payment of $20.00 must be received by Monday, December 21. Unpaid orders will be canceled and cannot be fulfilled.',
    );
    expect(reminderText(detail({ needsReminder: ['pickup'] }))).not.toContain('Balance');
  });

  it('offers Mark as reminded when the order needs a reminder but has no phone', async () => {
    const mock = stubShop({ 'orders.get': ok(detail({ customerPhone: '', needsReminder: ['pickup'] })), 'orders.markReminded': ok({ needsReminder: [] }) });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Mark as reminded' }));
    await waitFor(() => expect(sentRequests(mock).map((r) => r.action)).toContain('orders.markReminded'));
    expect(screen.queryByRole('link', { name: 'Text reminder' })).not.toBeInTheDocument();
  });

  it('offers Text a reminder when money is owed and the order is due soon (OR-02)', async () => {
    const order = detail({ status: 'Confirmed', dueDate: addDays(todayDate(), 1) });
    stubShop({ 'orders.get': ok(order) });
    renderScreen();
    const link = await screen.findByRole('link', { name: 'Text a reminder' });
    expect(screen.getByText('Money still owed')).toBeInTheDocument();
    const href = link.getAttribute('href') ?? '';
    expect(href.startsWith('sms:5550100100&body=')).toBe(true);
    expect(decodeURIComponent(href.split('&body=')[1] ?? '')).toBe(manualReminderText(order, todayDate()));
  });

  it('has no Text a reminder for a paid order far off, or without a phone', async () => {
    stubShop({ 'orders.get': ok(detail({ status: 'Paid', balanceDue: 0, dueDate: addDays(todayDate(), 10) })) });
    const first = renderScreen();
    expect(await screen.findByRole('button', { name: 'Copy customer link' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Text a reminder' })).not.toBeInTheDocument();
    first.unmount();

    stubShop({ 'orders.get': ok(detail({ customerPhone: '' })) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Copy customer link' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Text a reminder' })).not.toBeInTheDocument();
  });

  it('writes a hand-sent reminder for an unpaid deposit, a balance, and a passed date', () => {
    const today = '2026-12-20';
    const link = customerLink('T'.repeat(32));
    expect(manualReminderText(detail({ dueDate: '2026-12-21' }), today)).toBe(
      `Hi Ada Baker, a reminder about your order 1001. Requested delivery date: Monday, December 21. Balance due: $20.00. Payment must be received by Monday, December 21. Unpaid orders will be canceled and cannot be fulfilled. Your order: ${link}`,
    );
    expect(manualReminderText(detail({ status: 'Confirmed', fulfillment: 'pickup', dueDate: today, invoiceToken: '' }), today)).toBe(
      'Hi Ada Baker, a reminder about your order 1001. Requested pickup date: Sunday, December 20. Balance due: $20.00. Payment must be received by Monday, December 21. Unpaid orders will be canceled and cannot be fulfilled.',
    );
    expect(manualReminderText(detail({ status: 'Paid', balanceDue: 0, fulfillment: 'pickup', dueDate: '2026-12-18', invoiceToken: '' }), today)).toBe(
      'Hi Ada Baker, a reminder about your order 1001. Your pickup date was Friday, December 18. Let me know when works for you.',
    );
  });

  it('has no Text the link without a phone number', async () => {
    stubShop({ 'orders.get': ok(detail({ customerPhone: '' })) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Copy customer link' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Text the link' })).not.toBeInTheDocument();
  });

  it('hides the customer link when the order has none', async () => {
    stubShop({ 'orders.get': ok(detail({ invoiceToken: '' })) });
    renderScreen();
    expect(await screen.findByRole('heading', { name: 'Ada Baker' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy customer link' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Text the link' })).not.toBeInTheDocument();
    expect(screen.queryByText('Canceled by customer')).not.toBeInTheDocument();
  });

  it('says when the order is not found', async () => {
    stubShop({ 'orders.get': fail('NOT_FOUND', 'No order o1.') });
    renderScreen();
    expect(await screen.findByText('Order not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Orders' })).toHaveAttribute('href', '/admin/orders');
  });

  it('names the order’s drop and goes back to Orders (ADMIN-ORDERS-02)', async () => {
    const pies = { dropId: 'd1', name: 'Holiday pies', message: '', pickupDate: '2026-12-24', opensOn: '2026-12-01', closesOn: '2026-12-20', goods: [], ended: false, photoUrl: '', colors: null, ordered: {} };
    stubShop({ 'orders.get': ok(detail({ dropId: 'd1' })), 'drops.list': ok({ drops: [pies], today: '2026-12-01' }) });
    renderScreen();
    expect(await screen.findByText('Drop: Holiday pies')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Orders' })).toHaveAttribute('href', '/admin/orders');
  });

  it('shows an error with Try again', async () => {
    stubShop({ 'orders.get': fail('SERVER', 'The Orders tab is missing.') });
    renderScreen();
    expect(screen.getByLabelText('Loading the order')).toBeInTheDocument();
    expect(await screen.findByText('Couldn’t load this order', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

const lastRequest = (shop: ReturnType<typeof stubShop>, action: string) =>
  sentRequests(shop).filter((request) => request.action === action).at(-1);

describe('OrderDetailScreen payments and status (P3-T03)', () => {
  it('offers confirmation of the actual payment, keeping a partial payment in Requests', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail()), 'orders.addPayment': ok({ saved: true, status: 'Request', warnings: [] }) });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'More order actions' }));
    expect(within(await screen.findByRole('dialog', { name: 'More actions' })).queryByRole('button', { name: 'Mark as paid' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Confirm payment received' }));
    const sheet = await screen.findByRole('dialog', { name: 'Confirm payment received' });
    expect(within(sheet).getByLabelText('Amount')).toHaveValue('$20.00');
    await user.clear(within(sheet).getByLabelText('Amount'));
    await user.type(within(sheet).getByLabelText('Amount'), '5');
    expect(within(sheet).getByLabelText('Date')).toHaveValue(todayDate());
    await user.selectOptions(within(sheet).getByLabelText('Paid by'), 'Zelle');
    await user.type(within(sheet).getByLabelText('Note (optional)'), 'Deposit');
    expect(within(sheet).getByRole('checkbox', { name: 'Email a receipt to ada@example.com' })).toBeChecked();
    await user.click(within(sheet).getByRole('button', { name: 'Save payment' }));
    await waitFor(() =>
      expect(lastRequest(shop, 'orders.addPayment')?.payload).toEqual({
        orderId: 'o1', amount: 500, method: 'zelle', date: todayDate(), note: 'Deposit', override: false, email: true, siteUrl: SITE_URL,
      }),
    );
    expect(await screen.findByText('Payment recorded. The order is now Request. The email to the customer is on its way.')).toBeInTheDocument();
  });

  it('offers Confirm payment received, not Record deposit, when the whole total is due up front', async () => {
    const user = userEvent.setup();
    const shop = stubShop({
      'orders.get': ok(detail({ depositRequired: 3000, amountPaid: 0, balanceDue: 3000, payments: [] })),
      'orders.addPayment': ok({ saved: true, status: 'Paid', warnings: [] }),
    });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'More order actions' }));
    const more = await screen.findByRole('dialog', { name: 'More actions' });
    expect(within(more).queryByRole('button', { name: 'Mark as paid' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Record deposit' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm payment received' }));
    const sheet = await screen.findByRole('dialog', { name: 'Confirm payment received' });
    expect(within(sheet).getByLabelText('Amount')).toHaveValue('$30.00');
    await user.click(within(sheet).getByRole('button', { name: 'Save payment' }));
    await waitFor(() => expect(lastRequest(shop, 'orders.addPayment')?.payload).toMatchObject({ amount: 3000 }));
    expect(await screen.findByText(/The order is now Paid\./)).toBeInTheDocument();
  });

  it('saves a payment with a receipt email at once, even offline, and the save list sends it later (D-188)', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail()) });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Confirm payment received' }));
    const sheet = await screen.findByRole('dialog', { name: 'Confirm payment received' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(within(sheet).getByRole('button', { name: 'Save payment' }));
    expect(screen.getByText('Payment recorded. The order is now Paid. The email to the customer is on its way.')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toMatchObject([
      { action: 'orders.addPayment', payload: { email: true }, emailed: 'a receipt for order 1001' },
    ]);
    expect(lastRequest(shop, 'orders.addPayment')).toBeUndefined();
  });

  it('lets the baker skip the receipt email, and has no box without an email address', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail()), 'orders.addPayment': ok({ saved: true, status: 'Paid', warnings: [] }) });
    const view = renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Confirm payment received' }));
    const sheet = await screen.findByRole('dialog', { name: 'Confirm payment received' });
    await user.click(within(sheet).getByRole('checkbox', { name: 'Email a receipt to ada@example.com' }));
    await user.click(within(sheet).getByRole('button', { name: 'Save payment' }));
    // Without a receipt the payment shows at once and the save list sends it (D-134).
    expect(screen.getByText('Payment recorded. The order is now Paid.')).toBeInTheDocument();
    await waitFor(() => expect(lastRequest(shop, 'orders.addPayment')?.payload).toMatchObject({ email: false }));
    view.unmount();

    stubShop({ 'orders.get': ok(detail({ customerEmail: '' })) });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Confirm payment received' }));
    expect(within(await screen.findByRole('dialog', { name: 'Confirm payment received' })).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('warns about paying more than the balance and saves anyway when asked', async () => {
    const user = userEvent.setup();
    const shop = stubShop({
      'orders.get': ok(detail({ status: 'Confirmed' })),
      'orders.addPayment': ok({ saved: true, status: 'Paid', warnings: [] }),
    });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Confirm payment received' }));
    const sheet = await screen.findByRole('dialog', { name: 'Confirm payment received' });
    await user.click(within(sheet).getByRole('checkbox', { name: 'Email a receipt to ada@example.com' }));
    await user.clear(within(sheet).getByLabelText('Amount'));
    await user.type(within(sheet).getByLabelText('Amount'), '50');
    await user.click(within(sheet).getByRole('button', { name: 'Save payment' }));
    // Without a receipt email the warning is worked out here, before anything is sent.
    expect(await within(sheet).findByText('$50.00 is more than the $20.00 balance.')).toBeInTheDocument();
    expect(lastRequest(shop, 'orders.addPayment')).toBeUndefined();
    await user.click(within(sheet).getByRole('button', { name: 'Save anyway' }));
    expect(screen.getByText('Payment recorded. The order is now Paid.')).toBeInTheDocument();
    await waitFor(() => expect(lastRequest(shop, 'orders.addPayment')?.payload).toMatchObject({ amount: 5000, override: true, email: false }));
    expect(sentRequests(shop).filter((request) => request.action === 'orders.addPayment')).toHaveLength(1);
  });

  it('sends the invoice for a request after a check', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail({ status: 'Request', invoiceSentAt: '' })), 'orders.sendInvoice': ok({ status: 'Request' }) });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Send invoice' }));
    const check = await screen.findByRole('dialog', { name: 'Send the invoice?' });
    expect(within(check).getByText(/The full balance is due/)).toBeInTheDocument();
    expect(within(check).getByRole('checkbox', { name: 'Email it to ada@example.com' })).toBeChecked();
    await user.click(within(check).getByRole('button', { name: 'Send invoice' }));
    // Shown at once; the save list sends it and emails in the background (D-188).
    expect(screen.getByText('Invoice sent. The order is now Request. The email to the customer is on its way.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm payment received' })).toBeInTheDocument();
    await waitFor(() => expect(lastRequest(shop, 'orders.sendInvoice')?.payload).toEqual({ orderId: 'o1', email: true, siteUrl: SITE_URL }));
  });

  it('sends the invoice while offline and holds it, with its email, to send later', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail({ status: 'Request', invoiceSentAt: '' })) });
    renderScreen();
    const button = await screen.findByRole('button', { name: 'Send invoice' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(button);
    await user.click(within(await screen.findByRole('dialog', { name: 'Send the invoice?' })).getByRole('button', { name: 'Send invoice' }));
    expect(saveQueue.status(SHOP).pending).toMatchObject([{ action: 'orders.sendInvoice', emailed: 'the invoice for order 1001' }]);
    expect(lastRequest(shop, 'orders.sendInvoice')).toBeUndefined();
  });

  it('can send the invoice without the email, and says what happened', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail({ status: 'Request', invoiceSentAt: '' })), 'orders.sendInvoice': ok({ status: 'Request', email: 'off' }) });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Send invoice' }));
    const check = await screen.findByRole('dialog', { name: 'Send the invoice?' });
    await user.click(within(check).getByRole('checkbox', { name: 'Email it to ada@example.com' }));
    await user.click(within(check).getByRole('button', { name: 'Send invoice' }));
    await waitFor(() => expect(lastRequest(shop, 'orders.sendInvoice')?.payload).toMatchObject({ email: false }));
    expect(await screen.findByText('Invoice sent. The order is now Request.')).toBeInTheDocument();
  });

  it('says to text the link when the customer has no email', async () => {
    const user = userEvent.setup();
    const shop = stubShop({
      'orders.get': ok(detail({ status: 'Request', customerEmail: '', invoiceSentAt: '' })),
      'orders.sendInvoice': ok({ status: 'Pending Deposit', email: 'noAddress' }),
    });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Send invoice' }));
    const check = await screen.findByRole('dialog', { name: 'Send the invoice?' });
    expect(within(check).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(check).getByText(/No email on file/)).toBeInTheDocument();
    await user.click(within(check).getByRole('button', { name: 'Send invoice' }));
    await waitFor(() => expect(lastRequest(shop, 'orders.sendInvoice')?.payload).toMatchObject({ email: false }));
  });

  it('asks the baker to price a request before sending the invoice', async () => {
    stubShop({ 'orders.get': ok(detail({ status: 'Request', total: null, subtotal: null, balanceDue: null })) });
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Send invoice' })).toBeDisabled();
    expect(screen.getByText('Set a total above $0 before requesting payment.')).toBeInTheDocument();
  });

  it('marks a paid order complete, and shows no main button once complete', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail({ status: 'Paid', amountPaid: 3000, balanceDue: 0 })), 'orders.setStatus': ok({ status: 'Complete' }) });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Mark complete' }));
    expect(screen.getByText('The order is now Complete.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark complete' })).not.toBeInTheDocument();
    await waitFor(() => expect(lastRequest(shop, 'orders.setStatus')?.payload).toEqual({ orderId: 'o1', status: 'Complete' }));
  });

  it('changes the status while offline and holds it to send later', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail({ status: 'Paid', amountPaid: 3000, balanceDue: 0 })) });
    renderScreen();
    const button = await screen.findByRole('button', { name: 'Mark complete' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(button);
    expect(screen.getByText('The order is now Complete.')).toBeInTheDocument();
    expect(saveQueue.status(SHOP).pending).toHaveLength(1);
    expect(lastRequest(shop, 'orders.setStatus')).toBeUndefined();
  });

  it('hides the main button once complete, and cancels from the menu', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail({ status: 'Complete' })), 'orders.setStatus': ok({ status: 'Canceled' }) });
    renderScreen();
    await screen.findByRole('heading', { name: 'Ada Baker' });
    expect(screen.queryByRole('button', { name: /Record|Send invoice|Mark / })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More order actions' }));
    await user.click(await within(await screen.findByRole('dialog', { name: 'More actions' })).findByRole('button', { name: 'Cancel order' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Cancel this order?' })).getByRole('button', { name: 'Cancel order' }));
    await waitFor(() => expect(lastRequest(shop, 'orders.setStatus')?.payload).toEqual({ orderId: 'o1', status: 'Canceled' }));
  });

  it('changes the status by hand from the menu', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail({ status: 'Canceled' })), 'orders.setStatus': ok({ status: 'Confirmed' }) });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'More order actions' }));
    const changeStatus = await within(await screen.findByRole('dialog', { name: 'More actions' })).findByRole('button', { name: 'Change status' });
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument();
    await user.click(changeStatus);
    const sheet = await screen.findByRole('dialog', { name: 'Change status' });
    expect(within(sheet).queryByRole('option', { name: 'Confirmed' })).not.toBeInTheDocument();
    expect(within(sheet).getByRole('option', { name: 'Complete' })).toBeDisabled();
    await user.selectOptions(within(sheet).getByLabelText('Status'), 'Request');
    await user.click(within(sheet).getByRole('button', { name: 'Save status' }));
    await waitFor(() => expect(lastRequest(shop, 'orders.setStatus')?.payload).toEqual({ orderId: 'o1', status: 'Request' }));
    expect(await screen.findByText('The order is now Request.')).toBeInTheDocument();
  });

  it('removes a payment after a check', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail()), 'orders.deletePayment': ok({ status: 'Pending Deposit' }) });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Remove the $10.00 payment' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Remove this payment?' })).getByRole('button', { name: 'Remove payment' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove the $10.00 payment' })).not.toBeInTheDocument());
    await waitFor(() => expect(lastRequest(shop, 'orders.deletePayment')?.payload).toEqual({ orderId: 'o1', paymentId: 'p1' }));
  });
});

describe('OrderDetailScreen payment hasn’t arrived (OR-03)', () => {
  it.each(['light', 'dark'] as const)('tells the customer their reported payment hasn’t arrived, in %s mode', async (colorScheme) => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail()), 'orders.paymentNotReceived': ok({ status: 'Pending Deposit', email: 'sent' }) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    await user.click(await screen.findByRole('button', { name: 'Payment hasn’t arrived' }));
    const dialog = await screen.findByRole('dialog', { name: 'Payment hasn’t arrived?' });
    expect(within(dialog).getByRole('checkbox', { name: 'Email ada@example.com that it hasn’t arrived' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Mark as not received' }));
    await waitFor(() => expect(lastRequest(shop, 'orders.paymentNotReceived')?.payload).toEqual({ orderId: 'o1', email: true, siteUrl: SITE_URL }));
    expect(screen.getByText('Marked the payment as not received. The email to the customer is on its way.')).toBeInTheDocument();
  });

  it('can skip the email', async () => {
    const user = userEvent.setup();
    const shop = stubShop({ 'orders.get': ok(detail()), 'orders.paymentNotReceived': ok({ status: 'Pending Deposit', email: 'off' }) });
    renderScreen();
    await user.click(await screen.findByRole('button', { name: 'Payment hasn’t arrived' }));
    const dialog = await screen.findByRole('dialog', { name: 'Payment hasn’t arrived?' });
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Mark as not received' }));
    await waitFor(() => expect(lastRequest(shop, 'orders.paymentNotReceived')?.payload).toMatchObject({ email: false }));
  });
});

describe('Test orders (TEST-01)', () => {
  it.each(['light', 'dark'] as const)('says a test order is a test in %s mode', async (colorScheme) => {
    stubShop({ 'orders.get': ok(detail({ isTest: true })) });
    renderScreen({ colorScheme });
    expect(await screen.findByText('Test order')).toBeInTheDocument();
  });
});
