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

const show = (
  reply: ReturnType<typeof ok> | ReturnType<typeof fail>,
  more: Parameters<typeof stubShop>[0] = {},
  options: Parameters<typeof renderWithProviders>[1] & { fromCheckout?: boolean } = {},
) => {
  const mock = stubShop({ 'invoice.get': reply, ...more });
  const { fromCheckout = false, ...providerOptions } = options;
  renderWithProviders(
    <MemoryRouter initialEntries={[{ pathname: '/', hash: `#/i/${TOKEN}`, state: fromCheckout ? { paymentPrompt: true } : null }]}>
      <InvoiceView shopId={SHOP} token={TOKEN} />
    </MemoryRouter>,
    providerOptions,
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
  it.each([
    ['light', 'left', 'flex-start'],
    ['light', 'center', 'center'],
    ['dark', 'left', 'flex-start'],
    ['dark', 'center', 'center'],
    ['light', undefined, 'flex-start'],
  ] as const)('spaces the header and follows the email logo position (%s, %s)', async (colorScheme, headerLogoAlign, alignItems) => {
    const shop = { ...invoice().shop, headerLogoUrl: 'https://example.com/header.png', headerNameOn: false, headerLogoAlign };
    show(ok(invoice({}, { shop })), {}, { colorScheme, accent: '#2255aa' });
    const home = await screen.findByRole('link', { name: 'Crumb & Co' });
    const wrapper = home.parentElement;
    expect(wrapper?.tagName).toBe('DIV');
    expect(wrapper).toHaveStyle({ display: 'flex', width: '100%', flexDirection: 'column', alignItems });
    expect(wrapper?.parentElement?.style.getPropertyValue('--stack-gap')).toBe('3rem');
    expect(home).toHaveAttribute('href', '/');
    expect(home.querySelector('img')).toHaveAttribute('src', 'https://example.com/header.png');
  });

  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#2255aa'],
  ] as const)('leads checkout with payment methods, not a confirmation (%s, %s)', async (colorScheme, accent) => {
    const mock = show(ok(invoice({ status: 'Request', paymentDueDate: '2026-12-21' }, {
      amountDue: 2000,
      paymentMethods: [
        { method: 'venmo', handle: '@crumbco' },
        { method: 'paypal', handle: 'crumbco' },
        { method: 'cashapp', handle: '$crumbco' },
        { method: 'zelle', handle: 'pay@crumb.test' },
      ],
      cashNote: 'Arrange cash payment with the shop before the deadline.',
    })), {}, { colorScheme, accent, fromCheckout: true });
    const prompt = await screen.findByRole('dialog', { name: 'Payment required' });
    expect(within(prompt).getByRole('heading', { name: 'Pay $20.00 to confirm your order' })).toBeInTheDocument();
    expect(within(prompt).getByText(/Your order will not be fulfilled until full payment is received and verified/)).toBeInTheDocument();
    expect(within(prompt).getByText(/Monday, December 21/)).toBeInTheDocument();
    for (const method of ['Venmo', 'PayPal', 'Cash App']) {
      expect(within(prompt).getByRole('link', { name: `Pay with ${method}` })).toHaveAttribute('rel', 'noopener noreferrer');
    }
    expect(within(prompt).getByRole('link', { name: 'Pay with Venmo' })).toHaveAttribute('href', expect.stringContaining('20.00'));
    expect(within(prompt).getByText('pay@crumb.test')).toBeInTheDocument();
    expect(within(prompt).getByText('Arrange cash payment with the shop before the deadline.')).toBeInTheDocument();
    await waitFor(() => expect(prompt.contains(document.activeElement)).toBe(true));

    await userEvent.click(within(prompt).getByRole('button', { name: 'View invoice' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Payment required')).toBeInTheDocument();
    const pay = screen.getByRole('region', { name: 'Pay' });
    const handoff = screen.getByRole('region', { name: 'When and where' });
    expect(pay.compareDocumentPosition(handoff) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(pay).getByText(/Your order will not be fulfilled until full payment/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pay later/i })).not.toBeInTheDocument();
    expect(sentRequests(mock).filter(({ action }) => action !== 'invoice.get')).toEqual([]);
  });

  it('lets the customer dismiss the payment prompt with Escape without confirming payment', async () => {
    show(ok(invoice({ status: 'Request' })), {}, { fromCheckout: true });
    const prompt = await screen.findByRole('dialog', { name: 'Payment required' });
    await waitFor(() => expect(prompt.contains(document.activeElement)).toBe(true));
    await userEvent.tab();
    expect(prompt.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Amount due: $10.00' })).toHaveFocus());
    expect(screen.getByText('Payment required')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I sent payment' })).toBeInTheDocument();
  });

  it('does not imply a payment was made when a payment link is opened', async () => {
    const mock = show(ok(invoice({ status: 'Request' })), {}, { fromCheckout: true });
    const prompt = await screen.findByRole('dialog', { name: 'Payment required' });
    await userEvent.click(within(prompt).getByRole('link', { name: 'Pay with Venmo' }));
    expect(prompt).toBeInTheDocument();
    expect(within(prompt).getByText(/After sending payment, return to your invoice/)).toBeInTheDocument();
    expect(sentRequests(mock).filter(({ action }) => action !== 'invoice.get')).toEqual([]);
  });

  it('explains missing payment methods without inventing a way to pay', async () => {
    show(ok(invoice({ status: 'Request' }, { paymentMethods: [] })), {}, { fromCheckout: true });
    const prompt = await screen.findByRole('dialog', { name: 'Payment required' });
    expect(within(prompt).getByText('Crumb & Co will let you know how to pay.')).toBeInTheDocument();
    expect(within(prompt).queryByRole('link')).not.toBeInTheDocument();
    expect(within(prompt).getByRole('button', { name: 'View invoice' })).toBeInTheDocument();
  });

  it.each([
    ['already paid', { status: 'Paid', amountPaid: 2000, balanceDue: 0 }, { amountDue: 0 }],
    ['canceled', { status: 'Canceled' }, {}],
    ['complete', { status: 'Complete' }, {}],
    ['overdue', { paymentOverdue: true }, {}],
    ['payment reported', { customerMarkedPaid: true }, {}],
    ['unpriced', { total: null, invoiceSent: false }, { amountDue: null }],
    ['zero total', { total: 0 }, { amountDue: 0 }],
    ['not issued', { invoiceSent: false }, {}],
  ] satisfies [string, OrderPart, Partial<Omit<InvoiceData, 'order'>>][])('does not open a new-payment prompt for %s orders', async (_label, order, rest) => {
    show(ok(invoice(order, rest)), {}, { fromCheckout: true });
    await screen.findByRole('heading', { level: 1, name: 'Order BD-1042' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps a revisited invoice usable without reopening the checkout prompt', async () => {
    show(ok(invoice({ status: 'Request' })));
    await screen.findByRole('region', { name: 'Pay' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Payment required')).toBeInTheDocument();
  });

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
  it('shows the drop’s pickup time range beside the day (DROP-PICKUP-01)', async () => {
    show(ok(invoice({ dueTime: '', pickupFrom: '14:00', pickupUntil: '16:00' })));
    expect(await screen.findByText('Thursday, December 24, 2:00 PM to 4:00 PM')).toBeInTheDocument();
  });

  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#2255aa'],
  ] as const)('shows the order, totals and how to pay (%s mode, accent %s)', async (colorScheme, accent) => {
    show(ok(invoice()), {}, { colorScheme, accent });
    expect(await screen.findByRole('heading', { level: 1, name: 'Order BD-1042' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crumb & Co' })).toHaveAttribute('href', '/');
    expect(screen.getByText('Payment required')).toBeInTheDocument();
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
    expect(within(pay).getByText('Pay with Zelle')).toBeInTheDocument();
    expect(within(pay).getByText('pay@crumb.test')).toBeInTheDocument();
    expect(within(pay).getByRole('button', { name: 'Copy the Zelle details' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'hi@crumb.test' })).toHaveAttribute('href', 'mailto:hi@crumb.test');
    expect(screen.getByRole('link', { name: '(555) 010-2000' })).toHaveAttribute('href', 'tel:5550102000');
  });

  it('copies the payment note with one tap (SF-COPY-01)', async () => {
    const user = userEvent.setup();
    show(ok(invoice()));
    const pay = await screen.findByRole('region', { name: 'Pay' });
    await user.click(within(pay).getByRole('button', { name: 'Copy the payment note' }));
    expect(await navigator.clipboard.readText()).toBe('Crumb & Co order BD-1042');
    expect(within(pay).getByRole('button', { name: 'Copy the payment note' })).toHaveTextContent('Copied');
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

  it('lists an add-on just under its good with a plus, on the page and the receipt (ADDON-01)', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const lines = [
      { goodName: 'Cookie box', variant: '', qty: 2, lineTotal: 4000, itemNote: '' },
      { goodName: 'Sourdough', variant: '', qty: 1, lineTotal: 1200, itemNote: '' },
      { goodName: 'Gift box', variant: '', qty: 2, lineTotal: 400, itemNote: '', addOnFor: 1 },
    ];
    show(ok(invoice({ lines, amountPaid: 1000, balanceDue: 1000 }, { payments: [{ date: '2026-12-01', amount: 1000 }] })));
    const items = await screen.findByRole('region', { name: 'Your items' });
    expect(within(items).getAllByText(/ × /).map((text) => text.textContent)).toEqual(['2 × Cookie box', '+ 2 × Gift box', '1 × Sourdough']);
    await userEvent.click(screen.getByRole('button', { name: 'Print or save receipt' }));
    const rows = within(screen.getByRole('article', { name: 'Receipt' })).getAllByRole('row');
    expect(rows.slice(1, 4).map((row) => row.textContent)).toEqual(['2 × Cookie box$40.00', '+ 2 × Gift box$4.00', '1 × Sourdough$12.00']);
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
    expect(window.dataLayer).toContainEqual({ event: 'payment_reported', payment_method: 'venmo' });
    expect(JSON.stringify(window.dataLayer)).not.toContain(TOKEN);
    expect(sentRequests(mock).at(-1)).toMatchObject({
      action: 'invoice.markSent',
      payload: { token: TOKEN, method: 'venmo', note: 'Sent from Ada L' },
    });
  });

  it('shows "I sent payment" as sent at once, and asks the browser to finish sending it (D-188)', async () => {
    const user = userEvent.setup();
    const shop = show(ok(invoice()));
    const calls: RequestInit[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if ((JSON.parse(String(init.body)) as { action: string }).action !== 'invoice.markSent') return shop(url, init);
      calls.push(init);
      return new Promise(() => {});
    });
    await user.click(await screen.findByRole('button', { name: 'I sent payment' }));
    await user.click(screen.getByRole('button', { name: 'Let them know' }));
    expect(await screen.findByText('We’re waiting for Crumb & Co to confirm your payment.')).toBeInTheDocument();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.keepalive).toBe(true);
  });

  it('goes back to the form with the shop’s message when "I sent payment" is refused', async () => {
    const user = userEvent.setup();
    show(ok(invoice()), { 'invoice.markSent': fail('BAD_REQUEST', 'There’s nothing to pay on this order right now.') });
    await user.click(await screen.findByRole('button', { name: 'I sent payment' }));
    await user.type(screen.getByLabelText('Note (optional)'), 'Sent from Ada L');
    await user.click(screen.getByRole('button', { name: 'Let them know' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('There’s nothing to pay on this order right now.');
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('Sent from Ada L');
    expect(screen.queryByText('We’re waiting for Crumb & Co to confirm your payment.')).not.toBeInTheDocument();
  });

  it('keeps showing it as sent when the shop already got the note', async () => {
    const user = userEvent.setup();
    show(ok(invoice()), { 'invoice.markSent': fail('RATE_LIMITED', 'Thanks, we already got your note.') });
    await user.click(await screen.findByRole('button', { name: 'I sent payment' }));
    await user.click(screen.getByRole('button', { name: 'Let them know' }));
    await waitFor(() => expect(screen.getByText('We’re waiting for Crumb & Co to confirm your payment.')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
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
    expect(screen.getByText('Payment required')).toBeInTheDocument();
    expect(screen.queryByText('Confirmed')).not.toBeInTheDocument();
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
    show(ok(invoice()), {}, { fromCheckout: true });
    expect(await screen.findByText('You’re offline')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps very long names and notes readable', async () => {
    show(ok(invoice({ customerName: LONG, lines: [{ goodName: LONG, variant: '', qty: 1, lineTotal: null, itemNote: LONG }] })));
    expect(await screen.findByText(`For ${LONG}`)).toBeInTheDocument();
    expect(screen.getByText(`1 × ${LONG}`)).toBeInTheDocument();
    expect(screen.getByText('To be priced')).toBeInTheDocument();
  });
});

describe('Saved order page copy (FB-07)', () => {
  const PROJECT = 'bakedesk-374e2';
  /** The shop answers only when `release` is called; Firestore answers at once with `saved`. */
  function showWithCopy(saved: InvoiceData | null, live: ReturnType<typeof ok> | ReturnType<typeof fail>) {
    let release = () => {};
    const shopAnswer = new Promise<void>((resolve) => {
      release = resolve;
    });
    const mock = vi.fn(async (url: string) => {
      if (url.includes('firestore.googleapis.com')) {
        if (!saved) return new Response('{}', { status: 404 });
        return Response.json({ fields: { data: { stringValue: JSON.stringify(saved) }, publishedAt: { stringValue: '2026-11-30T11:00:00Z' } } });
      }
      await shopAnswer;
      return Response.json({ ...live, version: '0.2.0', serverTime: '2026-11-30T12:00:00Z' });
    });
    vi.stubGlobal('fetch', mock);
    renderWithProviders(
      <MemoryRouter>
        <InvoiceView shopId={SHOP} token={TOKEN} projectId={PROJECT} />
      </MemoryRouter>,
    );
    return { mock, release };
  }

  it('shows the saved copy at once, holds back paying until the shop answers, then shows the shop’s answer', async () => {
    const { mock, release } = showWithCopy(invoice({ orderNumber: 'BD-OLD' }), ok(invoice({ orderNumber: 'BD-1042' })));
    expect(await screen.findByRole('heading', { level: 1, name: 'Order BD-OLD' })).toBeInTheDocument();
    expect(screen.getByText('Checking your order is up to date…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /I sent payment/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel my order' })).not.toBeInTheDocument();
    expect(mock.mock.calls.map(([url]) => String(url))).toContain(
      `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/invoices/${TOKEN}`,
    );
    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'Order BD-1042' })).toBeInTheDocument();
    expect(screen.queryByText('Checking your order is up to date…')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel my order' })).toBeInTheDocument();
  });

  it('shows not found when the shop no longer has the order, even with a saved copy', async () => {
    const { release } = showWithCopy(invoice(), fail('NOT_FOUND', 'We couldn’t find that order.'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Order BD-1042' })).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'We couldn’t find that order' })).toBeInTheDocument();
  });

  it('waits for the shop as before when there is no copy yet', async () => {
    const { release } = showWithCopy(null, ok(invoice()));
    expect(await screen.findByText('Finding your order…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'Order BD-1042' })).toBeInTheDocument();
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

describe('Private pickup place and tips (DELIVERY-01)', () => {
  it.each(['light', 'dark'] as const)('links a paid order’s address to a map, with the instructions, in %s mode', async (colorScheme) => {
    show(ok(invoice({ status: 'Paid', pickupInstructions: 'In the side cabinet.' })), {}, { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('link', { name: 'Open in Maps' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=12%20Oak%20St');
    expect(screen.getByText('In the side cabinet.')).toBeInTheDocument();
    expect(screen.queryByText(/send the pickup address/)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Tip your baker' })).not.toBeInTheDocument();
  });

  it('tells an unpaid pickup customer when the address comes, but not a delivery customer', async () => {
    show(ok(invoice({ place: '' })));
    expect(await screen.findByText('We’ll send the pickup address once your payment is confirmed.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open in Maps' })).not.toBeInTheDocument();
  });

  it('says nothing about a pickup address on a delivery', async () => {
    show(ok(invoice({ fulfillment: 'delivery', place: '9 Elm Rd' })));
    expect(await screen.findByText(/9 Elm Rd/)).toBeInTheDocument();
    expect(screen.queryByText(/pickup address/)).not.toBeInTheDocument();
  });

  it('offers a tip without an amount on a complete order', async () => {
    show(ok(invoice({ status: 'Complete', place: '', balanceDue: 0 }, { amountDue: 0, tipMethods: [{ method: 'cashapp', handle: '$crumbs' }] })));
    const tips = await screen.findByRole('region', { name: 'Tip your baker' });
    expect(within(tips).getByRole('link', { name: /Tip with Cash App/ })).toHaveAttribute('href', 'https://cash.app/$crumbs');
  });
});
