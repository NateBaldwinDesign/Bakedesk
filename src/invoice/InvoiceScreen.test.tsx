import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { fail, ok, sentRequests, stubShop } from '../../tests/fakeShop';
import { buildShopTheme, DEFAULT_ACCENT } from '../logic/theme';
import type { InvoiceData } from '../logic/invoiceContracts';
import { InvoiceView } from './InvoiceScreen';

const SHOP = `AKfycb${'s'.repeat(60)}`;
const TOKEN = 'A'.repeat(32);
const LONG = 'Extraordinarily '.repeat(12).trim();

type OrderPart = Partial<InvoiceData['order']>;
const invoice = (order: OrderPart = {}, rest: Partial<Omit<InvoiceData, 'order'>> = {}): InvoiceData => ({
  shop: { name: 'Crumb & Co', logoUrl: '', contactEmail: 'hi@crumb.test', contactPhone: '(555) 010-2000', headerNameOn: true },
  theme: buildShopTheme(DEFAULT_ACCENT),
  dropTheme: null,
  order: {
    orderNumber: 'BD-1042',
    status: 'Pending Deposit',
    customerName: 'Ada Lovelace',
    dueDate: '2026-12-24',
    dueTime: '14:30',
    fulfillment: 'pickup',
    place: '12 Oak St',
    lines: [{ goodName: 'Sourdough', variant: 'Large', qty: 2, lineTotal: 2400, itemNote: 'Sliced please' }],
    subtotal: 2400,
    adjustments: [{ name: 'Friend discount', amount: -400 }],
    total: 2000,
    depositRequired: 1000,
    amountPaid: 0,
    balanceDue: 2000,
    invoiceSent: true,
    customerMarkedPaid: false,
    canceledByCustomer: false,
    ...order,
  },
  payments: [],
  amountDue: 1000,
  paymentMethods: [
    { method: 'venmo', handle: '@crumbco' },
    { method: 'zelle', handle: 'pay@crumb.test' },
  ],
  paymentNotes: '',
  cashNote: '',
  canCancel: true,
  ...rest,
});

const show = (reply: ReturnType<typeof ok> | ReturnType<typeof fail>, more: Parameters<typeof stubShop>[0] = {}, options = {}) => {
  const mock = stubShop({ 'invoice.get': reply, ...more });
  renderWithProviders(
    <MemoryRouter>
      <InvoiceView shopId={SHOP} token={TOKEN} />
    </MemoryRouter>,
    options,
  );
  return mock;
};

beforeEach(() => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Customer order page (P5-T03)', () => {
  it('does not thank an unverified payment claim as if payment were received', async () => {
    show(ok(invoice({ status: 'Request', customerMarkedPaid: true, paymentDueDate: '2026-12-21' })));
    expect(await screen.findByText('Payment reported - awaiting verification')).toBeInTheDocument();
    expect(screen.queryByText('Thanks for paying')).not.toBeInTheDocument();
    expect(screen.getByText(/Payment must be received by Monday, December 21/)).toBeInTheDocument();
  });

  it('does not invite a new payment on an overdue order but can report an earlier payment', async () => {
    show(ok(invoice({ status: 'Request', paymentOverdue: true, paymentDueDate: '2026-12-21' }, { paymentMethods: [] })));
    expect(await screen.findByText('Payment deadline passed')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pay with Venmo' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I sent payment' })).toBeInTheDocument();
  });
  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#2255aa'],
  ] as const)('shows the order, totals and how to pay (%s mode, accent %s)', async (colorScheme, accent) => {
    show(ok(invoice()), {}, { colorScheme, accent });
    expect(await screen.findByRole('heading', { level: 1, name: 'Order BD-1042' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crumb & Co' })).toHaveAttribute('href', '/');
    expect(screen.getByText('Waiting for payment')).toBeInTheDocument();
    expect(screen.getByText('Thursday, December 24, 2:30 PM')).toBeInTheDocument();
    const items = screen.getByRole('region', { name: 'Your items' });
    expect(within(items).getByText('2 × Sourdough (Large)')).toBeInTheDocument();
    expect(within(items).getByText('−$4.00')).toBeInTheDocument();
    expect(within(items).getByText('Total')).toBeInTheDocument();
    const pay = screen.getByRole('region', { name: 'Pay' });
    expect(within(pay).getByRole('heading', { name: 'Amount due: $10.00' })).toBeInTheDocument();
    const venmo = within(pay).getByRole('link', { name: 'Pay with Venmo' });
    expect(venmo).toHaveAttribute('href', expect.stringContaining('venmo.com'));
    expect(venmo).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(pay).getByText('pay@crumb.test')).toBeInTheDocument();
    expect(within(pay).getByRole('button', { name: 'Copy the Zelle details' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'hi@crumb.test' })).toHaveAttribute('href', 'mailto:hi@crumb.test');
    expect(screen.getByRole('link', { name: '(555) 010-2000' })).toHaveAttribute('href', 'tel:5550102000');
  });

  it('before the invoice is sent, shows an estimate and no payment', async () => {
    show(ok(invoice({ status: 'Request', invoiceSent: false, depositRequired: null }, { amountDue: null, paymentMethods: [] })));
    expect(await screen.findByText('We got your order')).toBeInTheDocument();
    expect(screen.getByText('Estimated total')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Pay' })).not.toBeInTheDocument();
    expect(screen.queryByText('Deposit')).not.toBeInTheDocument();
  });

  it("shows the shop's payment notes with the payment", async () => {
    show(ok(invoice({}, { paymentNotes: `Deposits are non-refundable. ${LONG}` })));
    const pay = await screen.findByRole('region', { name: 'Pay' });
    expect(within(pay).getByText(/Deposits are non-refundable\./)).toBeInTheDocument();
  });

  it('offers a printable receipt once a payment is recorded', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    show(ok(invoice({ amountPaid: 1000, balanceDue: 1000 }, { payments: [{ date: '2026-12-01', amount: 1000 }] })));
    await userEvent.click(await screen.findByRole('button', { name: 'Print or save receipt' }));
    expect(print).toHaveBeenCalled();
    expect(within(screen.getByRole('article', { name: 'Receipt' })).getByText('Order BD-1042 · Ada Lovelace')).toBeInTheDocument();
  });

  it('has no receipt before any payment', async () => {
    show(ok(invoice()));
    expect(await screen.findByRole('region', { name: 'Pay' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Print or save receipt' })).not.toBeInTheDocument();
  });

  it('says the shop will explain how to pay when no methods are set up', async () => {
    show(ok(invoice({}, { paymentMethods: [] })));
    expect(await screen.findByText('Crumb & Co will let you know how to pay.')).toBeInTheDocument();
  });

  it('shows how to pay in cash with the other methods (PAY-CASH-01)', async () => {
    show(ok(invoice({}, { cashNote: 'Cash at pickup is fine.' })));
    const pay = await screen.findByRole('region', { name: 'Pay' });
    expect(within(pay).getByText('Cash at pickup is fine.')).toBeInTheDocument();
    expect(within(pay).getByText('Cash')).toBeInTheDocument();
  });

  it('counts cash as a way to pay when it is the only one (PAY-CASH-01)', async () => {
    show(ok(invoice({}, { paymentMethods: [], cashNote: 'Cash at pickup.' })));
    expect(await screen.findByText('Cash at pickup.')).toBeInTheDocument();
    expect(screen.queryByText(/will let you know how to pay/)).not.toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('uses the storefront header logo and hides the name when the baker hid it (INV-HEADER-01, %s)', async (colorScheme) => {
    const shop = { ...invoice().shop, logoUrl: 'https://example.com/main.png', headerLogoUrl: 'https://example.com/header.png', headerNameOn: false };
    show(ok(invoice({}, { shop })), {}, { colorScheme });
    const home = await screen.findByRole('link', { name: 'Crumb & Co' });
    expect(home).toHaveAttribute('href', '/');
    expect(home.querySelector('img')).toHaveAttribute('src', 'https://example.com/header.png');
    expect(within(home).queryByText('Crumb & Co')).not.toBeInTheDocument();
  });

  it('shows the shop name beside the header logo when it is on (INV-HEADER-01)', async () => {
    const shop = { ...invoice().shop, logoUrl: 'https://example.com/main.png', headerLogoUrl: 'https://example.com/header.png' };
    show(ok(invoice({}, { shop })));
    const home = await screen.findByRole('link', { name: 'Crumb & Co' });
    expect(within(home).getByText('Crumb & Co')).toBeInTheDocument();
    expect(home.querySelector('img')).toHaveAttribute('alt', '');
  });

  it('tells the shop "I sent payment" and then shows it is waiting', async () => {
    const user = userEvent.setup();
    const mock = show(ok(invoice()), { 'invoice.markSent': ok(invoice({ customerMarkedPaid: true })) });
    await user.click(await screen.findByRole('button', { name: 'I sent payment' }));
    await user.type(screen.getByLabelText('Note (optional)'), 'Sent from Ada L');
    await user.click(screen.getByRole('button', { name: 'Let them know' }));
    expect(await screen.findByText('We’re waiting for Crumb & Co to confirm your payment.')).toBeInTheDocument();
    expect(sentRequests(mock).at(-1)).toMatchObject({
      action: 'invoice.markSent',
      payload: { token: TOKEN, method: 'venmo', note: 'Sent from Ada L' },
    });
  });

  it('shows the shop’s message when "I sent payment" is refused', async () => {
    const user = userEvent.setup();
    show(ok(invoice()), { 'invoice.markSent': fail('RATE_LIMITED', 'Please wait a minute and try again.') });
    await user.click(await screen.findByRole('button', { name: 'I sent payment' }));
    await user.click(screen.getByRole('button', { name: 'Let them know' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please wait a minute and try again.');
  });

  it('cancels after asking, and shows the canceled order', async () => {
    const user = userEvent.setup();
    const canceled = invoice({ status: 'Canceled', canceledByCustomer: true }, { amountDue: null, paymentMethods: [], canCancel: false });
    const mock = show(ok(invoice()), { 'invoice.cancel': ok(canceled) });
    await user.click(await screen.findByRole('button', { name: 'Cancel my order' }));
    await user.click(screen.getByRole('button', { name: 'Keep my order' }));
    expect(sentRequests(mock).some((request) => request.action === 'invoice.cancel')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Cancel my order' }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel it' }));
    expect(await screen.findByText('You canceled this order')).toBeInTheDocument();
    expect(screen.getByText('Canceled')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Pay' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel my order' })).not.toBeInTheDocument();
  });

  it('hides cancel once something is paid and lists the payments', async () => {
    show(
      ok(
        invoice(
          { status: 'Confirmed', amountPaid: 1000, balanceDue: 1000 },
          { canCancel: false, amountDue: 1000, payments: [{ date: '2026-12-01', amount: 1000 }] },
        ),
      ),
    );
    expect(await screen.findByRole('heading', { name: 'Amount due: $10.00' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Payments' })).getByText('Tuesday, December 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel my order' })).not.toBeInTheDocument();
  });

  it('says when the shop canceled the order', async () => {
    show(ok(invoice({ status: 'Canceled' }, { canCancel: false, amountDue: null })));
    expect(await screen.findByText('This order was canceled')).toBeInTheDocument();
  });

  it('shows a friendly not-found page for an unknown link', async () => {
    show(fail('NOT_FOUND', 'We couldn’t find that order.'));
    expect(await screen.findByRole('heading', { level: 1, name: 'We couldn’t find that order' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the menu' })).toBeInTheDocument();
  });

  it('offers Try again when the shop can’t be reached', async () => {
    show(fail('SERVER', 'boom'));
    // The page retries once before giving up.
    expect(
      await screen.findByRole('heading', { level: 1, name: 'We couldn’t load your order' }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('warns when offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    show(ok(invoice()));
    expect(await screen.findByText('You’re offline')).toBeInTheDocument();
  });

  it('keeps very long names and notes readable', async () => {
    show(ok(invoice({ customerName: LONG, lines: [{ goodName: LONG, variant: '', qty: 1, lineTotal: null, itemNote: LONG }] })));
    expect(await screen.findByText(`For ${LONG}`)).toBeInTheDocument();
    expect(screen.getByText(`1 × ${LONG}`)).toBeInTheDocument();
    expect(screen.getByText('To be priced')).toBeInTheDocument();
  });
});

describe('A drop’s own colors on the order page (DR-02)', () => {
  it.each(['light', 'dark'] as const)('uses the open drop’s colors in %s mode', async (colorScheme) => {
    const dropTheme = buildShopTheme('#2F5D8A');
    show(ok(invoice({}, { dropTheme: { theme: dropTheme, closesOn: '2099-12-31' } })), {}, { colorScheme, shopId: SHOP });
    expect(await screen.findByRole('heading', { level: 1, name: 'Order BD-1042' })).toBeInTheDocument();
    const css = () => [...document.querySelectorAll('style')].map((style) => style.textContent).join('\n');
    await waitFor(() => expect(css()).toContain(`--bd-color-accent: ${dropTheme.roles[colorScheme].accent}`));
  });
});
