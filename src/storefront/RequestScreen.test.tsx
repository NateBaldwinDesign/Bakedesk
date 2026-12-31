import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { fail, ok, sentRequests, stubShop, type FakeReply } from '../../tests/fakeShop';
import { buildShopTheme, DEFAULT_ACCENT } from '../logic/theme';
import { storefrontDataSchema, type PublicGood, type StorefrontData } from '../logic/storefrontContracts';
import { writeSessionJson } from '../storage';
import { InvoiceView } from '../invoice/InvoiceScreen';
import type { InvoiceData } from '../logic/invoiceContracts';
import { RequestPage } from './RequestScreen';
import { ADDRESS_AFTER_PAYMENT } from '../logic/pickupPlace';
import { saveStorefrontCopy } from './storefrontApi';

const shrink = vi.hoisted(() => vi.fn((file: Blob) => Promise.resolve(`/9j/${(file as File).name}`)));
vi.mock('../components/photo', async (original) => ({ ...(await original<object>()), shrinkPhoto: shrink }));

const SHOP = `AKfycb${'s'.repeat(60)}`;
const LONG = 'Extraordinarily '.repeat(12).trim();
const TOKEN = 'K'.repeat(32);

const savedInvoice = (amount = 6000, total: number | null = amount): InvoiceData => ({
  shop: { name: 'Crumb & Co', logoUrl: '', contactEmail: '', contactPhone: '', headerNameOn: true },
  theme: buildShopTheme(DEFAULT_ACCENT),
  dropTheme: null,
  order: {
    orderNumber: '1042', status: 'Request', customerName: 'Ada', dueDate: '2026-12-02', dueTime: null,
    fulfillment: 'delivery', place: '9 Elm Rd',
    lines: [{ goodName: 'Apple Pie', variant: '', qty: 2, lineTotal: total, itemNote: '' }],
    subtotal: total, adjustments: [], total, depositRequired: total, amountPaid: 0, balanceDue: total,
    invoiceSent: total !== null && total > 0, customerMarkedPaid: false, canceledByCustomer: false,
    paymentDueDate: '2026-12-02', paymentOverdue: false,
  },
  payments: [], amountDue: total === null ? null : amount,
  paymentMethods: [{ method: 'venmo', handle: '@crumbco' }],
  paymentNotes: '', cashNote: '', canCancel: true,
});

const pie: PublicGood = {
  addOns: [], goodId: 'pie',
  name: 'Apple Pie',
  categoryId: '',
  priceType: 'fixed',
  price: 3000,
  unitLabel: '',
  minQty: null,
  maxQty: null,
  qtyStep: null,
  availableDates: [],
  availableWeekdays: [],
  stockMode: 'none',
  description: '',
  allergens: '',
  imageUrl: '',
  featured: false,
  allowInspirationPhotos: true,
  stockLeft: null,
  dailyStock: null,
  tagIds: [],
  ingredients: [],
  boxContents: [],
  comingSoon: false,
  inBoxes: [],
};

const shop = (changes: Partial<StorefrontData['ordering']> = {}, paused = false): StorefrontData => ({
  shop: {
    name: 'Crumb & Co',
    headerNameOn: true,
    tagline: '',
    heroEyebrow: '',
    heroText: '',
    landingTitle: '',
    landingText: '',
    landingPhotoUrl: '',
    showLeadTime: true,
    showHandoff: true,
    location: '',
    heroLogoShape: null,
    ctaOn: true,
    reviewsOn: false,
    ctaTitle: '',
    ctaText: '',
    ctaButton: '',
    announcement: '',
    paused,
    currency: 'USD',
    logoUrl: '',
    coverUrl: '',
    aboutText: '',
    aboutImageUrl: '',
    policiesText: '',
    contactEmail: '',
    contactPhone: '',
    socialLinks: [],
    businessDetails: '',
    sections: { upcomingDrop: true, featured: true, menu: true, about: true, gallery: true, policies: true, faq: true },
  },
  theme: buildShopTheme(DEFAULT_ACCENT),
  categories: [],
  goods: [pie],
  tags: [],
  faq: [],
  blogPages: [],
  gallery: [],
  reviews: [],
  farmstand: null,
  ordering: {
    today: '2026-11-30',
    paymentPolicyDays: 0,
    rules: { paused, leadTimeDays: 0, maxOrdersPerDay: 1, bookingHorizonMonths: 3, blockedDates: [] },
    booked: [{ date: '2026-11-30', orders: 1, goods: {} }],
    questions: [{ questionId: 'q1', label: 'Pickup time', type: 'choice', options: ['Morning', 'Afternoon'], required: true, scope: 'all', scopeIds: [] }],
    pickupAddress: '',
    deliveryOn: false,
    requestsOn: true,
    termsText: 'No refunds after baking.',
    termsRequired: true,
    ...changes,
  },
});

function InvoiceDestination() {
  const location = useLocation();
  return (
    <>
      <h1>Invoice</h1>
      <output aria-label="Invoice address">{location.pathname}{location.search}{location.hash}</output>
      <output aria-label="Payment prompt">{JSON.stringify(location.state)}</output>
      <InvoiceView shopId={SHOP} token={location.hash.slice('#/i/'.length)} />
    </>
  );
}

function RequestRoutes() {
  return (
    <Routes>
      <Route path="/request" element={<RequestPage shopId={SHOP} />} />
      <Route path="/" element={<InvoiceDestination />} />
    </Routes>
  );
}

const open = (data: StorefrontData, submit: FakeReply | (() => FakeReply), options: Parameters<typeof renderWithProviders>[1] = {}, invoice: FakeReply | (() => FakeReply) = ok(savedInvoice())) => {
  const mock = stubShop({ 'storefront.get': ok(data), 'order.submit': submit, 'invoice.get': invoice });
  renderWithProviders(
    <MemoryRouter initialEntries={['/request']}>
      <RequestRoutes />
    </MemoryRouter>,
    options,
  );
  return mock;
};

const next = () => userEvent.click(screen.getByRole('button', { name: 'Next' }));

const FULL = 'That day just filled up. Please choose another day.';

/** Fills every step up to the review, checking each step stops on a missing answer. `onDetails` runs on step 3. */
async function fillIn(onDetails: () => unknown = () => undefined) {
  await userEvent.click(await screen.findByRole('button', { name: `Monday, November 30, ${FULL}` }));
  expect(screen.getByRole('alert')).toHaveTextContent(FULL);
  await next();
  expect(screen.getByRole('heading', { level: 1, name: 'Choose a day' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Next month' }));
  await userEvent.click(screen.getByRole('button', { name: 'Wednesday, December 2, available' }));
  await next();

  expect(screen.getByRole('heading', { level: 1, name: 'Pickup or delivery' })).toBeInTheDocument();
  expect(screen.getByText(ADDRESS_AFTER_PAYMENT)).toBeInTheDocument();
  await next();

  expect(screen.getByRole('heading', { level: 1, name: 'A few details' })).toBeInTheDocument();
  await next();
  expect(screen.getByRole('alert')).toHaveTextContent('Answer “Pickup time”.');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: /Pickup time/ }), 'Morning');
  await userEvent.type(screen.getByLabelText('Anything else the baker should know?'), LONG);
  await onDetails();
  await next();

  expect(screen.getByRole('heading', { level: 1, name: 'How to reach you' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 2, name: 'Payment terms' })).toBeInTheDocument();
  expect(screen.getByText(/Payment must be received by .+\. Unpaid orders will be canceled/)).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText(/Your name/), 'Ada');
  await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
  await next();
  expect(screen.getByRole('alert')).toHaveTextContent('Please agree to the terms.');
  expect(screen.getByText('No refunds after baking.')).toBeInTheDocument();
  await userEvent.click(screen.getByLabelText('I agree to the terms'));
  await next();
  expect(screen.getByRole('heading', { level: 1, name: 'Check and send' })).toBeInTheDocument();
}

beforeEach(() => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  window.sessionStorage.clear();
  writeSessionJson(`cart:${SHOP}`, [{ goodId: 'pie', qty: 2, itemNote: '' }]);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  act(() => window.dispatchEvent(new Event('online')));
});

describe('RequestPage (P5-T01 part 3)', () => {
  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#2255AA'],
  ] as const)('walks through each step and sends the request (%s mode, accent %s)', async (colorScheme, accent) => {
    const mock = open(shop(), ok({ orderNumber: '1042', total: 6000, orderToken: 'K'.repeat(32) }), { colorScheme, accent });
    await fillIn();
    expect(screen.getByText('Wednesday, December 2')).toBeInTheDocument();
    expect(screen.getByText('Pickup')).toBeInTheDocument();
    expect(screen.getByText('2 × Apple Pie')).toBeInTheDocument();
    expect(screen.getAllByText('$60.00')).toHaveLength(2);

    expect(screen.getByText(/Your order will not be fulfilled until full payment/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    const prompt = await screen.findByRole('dialog', { name: 'Payment required' });
    expect(await within(prompt).findByRole('link', { name: 'Pay with Venmo' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Invoice' })).not.toBeInTheDocument();
    await userEvent.click(within(prompt).getByRole('button', { name: 'View invoice' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoice' })).toBeInTheDocument();
    expect(screen.getByLabelText('Invoice address')).toHaveTextContent(`/#/i/${'K'.repeat(32)}`);
    expect(screen.getByLabelText('Payment prompt')).not.toHaveTextContent('"paymentPrompt":true');
    expect(screen.queryByRole('heading', { name: 'Order sent' })).not.toBeInTheDocument();

    const sent = sentRequests(mock).find((request) => request.action === 'order.submit');
    expect(sent?.payload).toMatchObject({
      customer: { name: 'Ada', email: 'ada@example.com', phone: '' },
      dueDate: '2026-12-02',
      fulfillment: 'pickup',
      address: '',
      lines: [{ goodId: 'pie', qty: 2, note: '' }],
      answers: [{ questionId: 'q1', value: 'Morning' }],
      notes: LONG,
      termsAccepted: true,
      website: '',
    });
    expect(window.sessionStorage.getItem(Object.keys(window.sessionStorage).find((key) => key.endsWith(`cart:${SHOP}`)) ?? '')).toBe('[]');
  });

  it('keeps everything typed when the day fills up, and goes back to the calendar', async () => {
    const mock = open(shop(), fail('UNAVAILABLE_DATE', FULL));
    await fillIn();
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(FULL);
    expect(screen.getByRole('heading', { level: 1, name: 'Choose a day' })).toBeInTheDocument();
    expect(sentRequests(mock).filter((request) => request.action === 'storefront.get').length).toBeGreaterThan(1);

    await next();
    await next();
    await next();
    expect(screen.getByLabelText(/Your name/)).toHaveValue('Ada');
  });

  it.each([null, 0])('opens the private invoice even when the script returns an unresolved total of %s', async (total) => {
    open(shop(), ok({ orderNumber: '1042', total, orderToken: TOKEN }), {}, ok(savedInvoice(total ?? 0, total)));
    await fillIn();
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    await userEvent.click(await screen.findByRole('button', { name: 'View invoice' }));
    expect(await screen.findByRole('heading', { name: 'Invoice' })).toBeInTheDocument();
    expect(screen.getByLabelText('Invoice address')).toHaveTextContent(`/#/i/${'K'.repeat(32)}`);
    expect(screen.queryByRole('heading', { name: 'Order sent' })).not.toBeInTheDocument();
  });

  it('shows the shop’s message when a good sold out', async () => {
    open(shop(), fail('CONFLICT', 'Apple Pie is sold out that day.'));
    await fillIn();
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Apple Pie is sold out that day.');
    expect(screen.getByRole('heading', { level: 1, name: 'Check and send' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /Pay with/ })).not.toBeInTheDocument();
  });

  describe('Immediate payment prompt (PAY-CHECKOUT-02)', () => {
    it('opens before submission resolves and, with an older script, prepares payment in place and reuses the invoice on navigation', async () => {
      const mock = open(shop(), ok({ orderNumber: '1042', total: 6000, orderToken: TOKEN }));
      const answerNormally = mock.getMockImplementation()!;
      let finishSubmit: (reply: Response) => void = () => { throw new Error('Submission has not started'); };
      let finishInvoice: (reply: Response) => void = () => { throw new Error('Invoice has not started'); };
      mock.mockImplementation((url, init) => {
        const { action } = JSON.parse(String(init?.body)) as { action: string };
        if (action === 'order.submit') return new Promise((resolve) => { finishSubmit = resolve; });
        if (action === 'invoice.get') return new Promise((resolve) => { finishInvoice = resolve; });
        return answerNormally(url, init);
      });
      await fillIn();
      await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
      const prompt = screen.getByRole('dialog', { name: 'Payment required' });
      expect(within(prompt).getByRole('status')).toHaveTextContent('Saving your order and writing up your invoice…');
      expect(within(prompt).queryByRole('button', { name: 'View invoice' })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Pay with/ })).not.toBeInTheDocument();
      expect(sentRequests(mock).filter(({ action }) => action === 'invoice.get')).toHaveLength(0);

      await act(async () => finishSubmit(Response.json({ ...ok({ orderNumber: '1042', total: 6500, orderToken: TOKEN }), version: '0.84.0', serverTime: '2026-11-30T12:00:00Z' })));
      await waitFor(() => expect(sentRequests(mock).filter(({ action }) => action === 'invoice.get')).toHaveLength(1));
      expect(sentRequests(mock).find(({ action }) => action === 'invoice.get')?.payload).toEqual({ token: TOKEN, checkout: true });
      expect(screen.getByRole('dialog')).toBe(prompt);
      expect(within(prompt).getByRole('status')).toHaveTextContent('Your order is in! Getting your payment options ready…');
      expect(screen.queryByRole('heading', { name: 'Invoice' })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Pay with/ })).not.toBeInTheDocument();

      await act(async () => finishInvoice(Response.json({ ...ok(savedInvoice(6500)), version: '0.84.0', serverTime: '2026-11-30T12:00:00Z' })));
      const pay = await within(prompt).findByRole('link', { name: 'Pay with Venmo' });
      expect(within(prompt).getByRole('heading', { name: 'Pay $65.00 to confirm your order' })).toBeInTheDocument();
      expect(pay).toHaveAttribute('href', expect.stringContaining('amount=65.00'));
      expect(pay).toHaveAttribute('href', expect.stringContaining('order%201042'));
      await userEvent.click(within(prompt).getByRole('button', { name: 'View invoice' }));
      expect(await screen.findByRole('heading', { name: 'Order 1042' })).toBeInTheDocument();
      expect(screen.queryByText('Finding your order…')).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(sentRequests(mock).map(({ action }) => action).filter((action) => action !== 'storefront.get')).toEqual(['order.submit', 'invoice.get']);
    });

    it('shows payment options from the order reply alone, with no second call (PAY-CHECKOUT-03)', async () => {
      const mock = open(shop(), ok({ orderNumber: '1042', total: 6500, orderToken: TOKEN, invoice: savedInvoice(6500) }));
      await fillIn();
      await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
      const prompt = screen.getByRole('dialog', { name: 'Payment required' });
      const pay = await within(prompt).findByRole('link', { name: 'Pay with Venmo' });
      expect(pay).toHaveAttribute('href', expect.stringContaining('amount=65.00'));
      expect(within(prompt).queryByRole('status')).not.toBeInTheDocument();
      await userEvent.click(within(prompt).getByRole('button', { name: 'View invoice' }));
      expect(await screen.findByRole('heading', { name: 'Order 1042' })).toBeInTheDocument();
      expect(sentRequests(mock).map(({ action }) => action).filter((action) => action !== 'storefront.get')).toEqual(['order.submit']);
    });

    it('retries invoice preparation without placing a second order', async () => {
      let attempts = 0;
      const mock = open(shop(), ok({ orderNumber: '1042', total: 6000, orderToken: TOKEN }), {}, () =>
        ++attempts === 1 ? fail('SERVER', 'Please try again.') : ok(savedInvoice()));
      await fillIn();
      await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
      const prompt = await screen.findByRole('dialog', { name: 'Payment required' });
      expect(await within(prompt).findByRole('alert')).toHaveTextContent('Your order is saved; you do not need to place it again.');
      expect(within(prompt).queryByRole('link', { name: /Pay with/ })).not.toBeInTheDocument();
      await userEvent.click(within(prompt).getByRole('button', { name: 'Try again' }));
      expect(await within(prompt).findByRole('link', { name: 'Pay with Venmo' })).toBeInTheDocument();
      expect(sentRequests(mock).filter(({ action }) => action === 'order.submit')).toHaveLength(1);
      expect(sentRequests(mock).filter(({ action }) => action === 'invoice.get')).toHaveLength(2);
    });

    it('can close while saving, without enabling another submission or reopening itself', async () => {
      const mock = open(shop(), ok({ orderNumber: '1042', total: 6000, orderToken: TOKEN }));
      const answerNormally = mock.getMockImplementation()!;
      let finish: (reply: Response) => void = () => { throw new Error('Submission has not started'); };
      mock.mockImplementation((url, init) => {
        const { action } = JSON.parse(String(init?.body)) as { action: string };
        return action === 'order.submit' ? new Promise((resolve) => { finish = resolve; }) : answerNormally(url, init);
      });
      await fillIn();
      await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(screen.getByRole('button', { name: 'Place order and pay' })).toBeDisabled();
      await act(async () => finish(Response.json({ ...ok({ orderNumber: '1042', total: 6000, orderToken: TOKEN }), version: '0.84.0', serverTime: '2026-11-30T12:00:00Z' })));
      await waitFor(() => expect(screen.getByRole('button', { name: 'View invoice' })).toBeEnabled());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Place order and pay' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Order sent' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Payment options' }));
      expect(await screen.findByRole('dialog')).toBeInTheDocument();
      expect(sentRequests(mock).filter(({ action }) => action === 'order.submit')).toHaveLength(1);
    });

    it.each([
      ['paid', { status: 'Paid', amountPaid: 6000 }, 0],
      ['canceled', { status: 'Canceled' }, 6000],
      ['complete', { status: 'Complete' }, 6000],
      ['overdue', { paymentOverdue: true }, 6000],
      ['unissued', { invoiceSent: false }, 6000],
      ['already reported', { customerMarkedPaid: true }, 6000],
    ] satisfies [string, Partial<InvoiceData['order']>, number][])('does not offer fresh payment for %s work', async (_label, changes, amountDue) => {
      const invoice = savedInvoice();
      open(shop(), ok({ orderNumber: '1042', total: 6000, orderToken: TOKEN }), {}, ok({
        ...invoice, order: { ...invoice.order, ...changes }, amountDue,
      }));
      await fillIn();
      await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole('button', { name: 'View invoice' })).toBeEnabled());
      expect(screen.queryByRole('link', { name: /Pay with/ })).not.toBeInTheDocument();
    });

    it('hides payment links and explains a lost connection after the order is saved', async () => {
      open(shop(), ok({ orderNumber: '1042', total: 6000, orderToken: TOKEN }));
      await fillIn();
      await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
      await screen.findByRole('link', { name: 'Pay with Venmo' });
      await act(async () => {
        vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        window.dispatchEvent(new Event('offline'));
      });
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(screen.getByRole('status')).toHaveTextContent('Your order is saved. Connect to the internet');
      expect(screen.queryByRole('link', { name: /Pay with/ })).not.toBeInTheDocument();
    });
  });

  it('offers only pickup when delivery is off', async () => {
    open(shop({ deliveryOn: false }), ok({ orderNumber: '1', total: null }));
    await userEvent.click(await screen.findByRole('button', { name: 'Next month' }));
    await userEvent.click(screen.getByRole('button', { name: 'Wednesday, December 2, available' }));
    await next();
    expect(screen.getByText(ADDRESS_AFTER_PAYMENT)).toBeInTheDocument();
    expect(screen.queryByText('Delivery')).not.toBeInTheDocument();
  });

  it('sends customers back to the menu when the request is empty', async () => {
    writeSessionJson(`cart:${SHOP}`, []);
    open(shop(), ok({ orderNumber: '1', total: null }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Your cart is empty' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Back to the menu' })).toHaveAttribute('href', '/');
  });

  it('says so when the shop is paused', async () => {
    open(shop({}, true), ok({ orderNumber: '1', total: null }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Not taking orders right now' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });

  it('can’t send while offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    open(shop({ questions: [], termsRequired: false, deliveryOn: false }), ok({ orderNumber: '1', total: null }));
    await userEvent.click(await screen.findByRole('button', { name: 'Next month' }));
    await userEvent.click(screen.getByRole('button', { name: 'Wednesday, December 2, available' }));
    await next();
    await next();
    await next();
    await userEvent.type(screen.getByLabelText(/Your name/), 'Ada');
    await userEvent.type(screen.getByLabelText('Phone'), '555 123 4567');
    await next();
    expect(screen.getByText(/Connect to the internet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Place order and pay' })).toBeDisabled();
  });

  it('shows a retry when the form can’t load', async () => {
    stubShop({ 'storefront.get': fail('BAD_REQUEST', 'nope') });
    renderWithProviders(
      <MemoryRouter>
        <RequestPage shopId={SHOP} />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'We couldn’t load the order form' })).toBeInTheDocument();
  });
});

describe('RequestPage Google Analytics events (D-206)', () => {
  const named = (event: string) => (window.dataLayer ?? []).filter((entry) => (entry as { event?: string }).event === event);

  it('records the checkout start, each step reached, the sale and a payment link, with no customer details', async () => {
    delete window.dataLayer;
    open(shop(), ok({ orderNumber: '1042', total: 6000, orderToken: TOKEN }));
    await fillIn();
    expect(named('begin_checkout')).toEqual([
      { event: 'begin_checkout', order_kind: 'menu', ecommerce: { currency: 'USD', value: 60, items: [{ item_id: 'pie', item_name: 'Apple Pie', price: 30, quantity: 2 }] } },
    ]);
    expect(named('checkout_step').map((entry) => (entry as { step_name: string }).step_name)).toEqual(['day', 'handoff', 'details', 'contact', 'review']);

    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    const prompt = await screen.findByRole('dialog', { name: 'Payment required' });
    expect(named('purchase')).toEqual([
      {
        event: 'purchase',
        order_kind: 'menu',
        ecommerce: { currency: 'USD', value: 60, transaction_id: '1042', items: [{ item_id: 'pie', item_name: 'Apple Pie', price: 30, quantity: 2 }] },
      },
    ]);
    const venmo = await within(prompt).findByRole('link', { name: 'Pay with Venmo' });
    venmo.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(venmo);
    expect(named('payment_link_click')).toEqual([{ event: 'payment_link_click', payment_method: 'venmo' }]);
    expect(JSON.stringify(window.dataLayer)).not.toMatch(/Ada|ada@example\.com|9 Elm Rd|KKKK/);
  });
});

describe('RequestPage add-ons (ADDON-01)', () => {
  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('lists each add-on under its good and sends only the ones still offered (%s mode)', async (colorScheme, accent) => {
    const data = shop();
    data.goods = data.goods.map((good) =>
      good.goodId === 'pie'
        ? { ...good, addOns: [{ addOnId: 'gift', name: 'Gift box', description: '', price: 250, imageUrl: '', tagIds: [], stockLeft: null, dailyStock: null, included: false }] }
        : good,
    );
    writeSessionJson(`cart:${SHOP}`, [{ goodId: 'pie', qty: 2, itemNote: '', addOnIds: ['gone', 'gift'] }]);
    const mock = open(data, ok({ orderNumber: '1042', total: 6500, orderToken: TOKEN }), { colorScheme, accent });
    await fillIn();
    expect(screen.getByText('2 × Apple Pie')).toBeInTheDocument();
    expect(screen.getByText('+ 2 × Gift box')).toBeInTheDocument();
    expect(screen.getByText('$5.00')).toBeInTheDocument();
    expect(screen.getAllByText('$65.00').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    await waitFor(() => expect(sentRequests(mock).some((request) => request.action === 'order.submit')).toBe(true));
    expect(sentRequests(mock).find((request) => request.action === 'order.submit')?.payload).toMatchObject({
      lines: [{ goodId: 'pie', qty: 2, note: '', addOnIds: ['gift'] }],
    });
  });
});

describe('RequestPage inspiration photos (P5-T01 part 4)', () => {
  const photo = (name: string) => new File(['x'], name, { type: 'image/jpeg' });
  const fileInput = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;

  it('adds up to 3 photos when a good takes them, lets the customer remove one, and sends the rest', async () => {
    const mock = open({ ...shop(), goods: [{ ...pie, allowInspirationPhotos: true }] }, ok({ orderNumber: '1042', total: 6000 }));
    await fillIn(async () => {
      expect(screen.getByRole('button', { name: 'Add photos' })).toBeInTheDocument();
      await userEvent.upload(fileInput(), [photo('a'), photo('b'), photo('c'), photo('d')]);
      expect(await screen.findByRole('img', { name: 'Your photo 3' })).toBeInTheDocument();
      expect(screen.getAllByRole('img', { name: /Your photo/ })).toHaveLength(3);
      expect(screen.getByText('You can add up to 3 photos.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add photos' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Remove photo 2' }));
      expect(screen.getAllByRole('img', { name: /Your photo/ })).toHaveLength(2);
    });
    expect(screen.getByText('2 photos')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    await screen.findByRole('heading', { level: 1, name: 'Order sent' });
    expect(sentRequests(mock).find((request) => request.action === 'order.submit')?.payload).toMatchObject({ photos: ['/9j/a', '/9j/c'] });
  });

  it('turns away a photo that is still too big after shrinking', async () => {
    shrink.mockResolvedValueOnce(`/9j/${'A'.repeat(1_200_000)}`);
    open({ ...shop(), goods: [{ ...pie, allowInspirationPhotos: true }] }, ok({ orderNumber: '1042', total: 6000 }));
    await fillIn(async () => {
      await userEvent.upload(fileInput(), [photo('huge')]);
      expect(await screen.findByText('That photo is too big, even after shrinking. Please try another one.')).toBeInTheDocument();
      expect(screen.queryByRole('img', { name: /Your photo/ })).not.toBeInTheDocument();
    });
  });

  it('skips the details step when no good in the request allows customization (SF-CHECKOUT-01)', async () => {
    const data = shop();
    open({ ...data, goods: [{ ...pie, allowInspirationPhotos: false }], ordering: { ...data.ordering, termsRequired: false } }, ok({ orderNumber: '1042', total: 6000 }));
    await userEvent.click(await screen.findByRole('button', { name: 'Wednesday, December 2, available' }).catch(async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Next month' }));
      return screen.getByRole('button', { name: 'Wednesday, December 2, available' });
    }));
    await next();
    expect(screen.getByRole('heading', { level: 1, name: 'Pickup or delivery' })).toBeInTheDocument();
    await next();
    expect(screen.getByRole('heading', { level: 1, name: 'How to reach you' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Anything else the baker should know?')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add photos' })).not.toBeInTheDocument();
    // Payment terms show even when the baker's own terms are off (SF-CHECKOUT-02).
    expect(screen.getByRole('heading', { level: 2, name: 'Payment terms' })).toBeInTheDocument();
    expect(screen.getByText(/full payment is received and verified\. Payment must be received by/)).toBeInTheDocument();
    expect(screen.queryByText('No refunds after baking.')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'I agree to the terms' })).not.toBeInTheDocument();
  });
});


describe('RequestPage for a drop (BK-02)', () => {
  const drop = { dropId: 'd1', name: 'Holiday pies', message: '', state: 'open' as const, opensOn: '2026-11-28', closesOn: '2026-12-05', pickupDate: '2026-12-07', goods: [pie], photoUrl: '', featured: [], theme: null };
  const openDrop = (data: StorefrontData, submit: FakeReply = ok({ orderNumber: '1043', total: 6000, orderToken: 'D'.repeat(32) })) => {
    writeSessionJson(`cart:${SHOP}:drop`, [{ goodId: 'pie', qty: 2, itemNote: '' }]);
    const mock = stubShop({ 'storefront.get': ok(data), 'order.submit': submit, 'invoice.get': ok(savedInvoice()) });
    renderWithProviders(
      <MemoryRouter initialEntries={['/request?drop=d1']}>
        <RequestRoutes />
      </MemoryRouter>,
    );
    return mock;
  };

  it.each([false, true])('skips the day and pickup steps and goes straight to payment (test mode: %s)', async (testMode) => {
    const mock = openDrop({ ...shop(), testMode, goods: [], drops: [{ ...drop, pickupFrom: '14:00', pickupUntil: '16:00' }] });
    expect(await screen.findByRole('heading', { level: 1, name: 'A few details' })).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /Pickup time/ }), 'Morning');
    await next();
    await userEvent.type(screen.getByLabelText(/Your name/), 'Ada');
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
    await userEvent.click(screen.getByLabelText('I agree to the terms'));
    await next();
    expect(screen.getByText('Pickup between 2:00 PM and 4:00 PM')).toBeInTheDocument();
    expect(screen.getByText(/Your order will not be fulfilled until full payment/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    const prompt = await screen.findByRole('dialog', { name: 'Payment required' });
    await within(prompt).findByRole('link', { name: 'Pay with Venmo' });
    await userEvent.click(within(prompt).getByRole('button', { name: 'View invoice' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoice' })).toBeInTheDocument();
    expect(screen.getByLabelText('Invoice address')).toHaveTextContent(`/#/i/${'D'.repeat(32)}`);
    expect(screen.getByLabelText('Payment prompt')).not.toHaveTextContent('"paymentPrompt":true');
    expect(screen.queryByRole('heading', { name: 'Order sent' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pay later' })).not.toBeInTheDocument();
    expect(sentRequests(mock).find((request) => request.action === 'order.submit')?.payload).toMatchObject({
      dropId: 'd1',
      dueDate: '2026-12-07',
      fulfillment: 'pickup',
      lines: [{ goodId: 'pie', qty: 2 }],
    });
  });

  it('says so when the drop has closed', async () => {
    openDrop({ ...shop(), drops: [] });
    expect(await screen.findByRole('heading', { level: 1, name: 'This drop isn’t taking orders' })).toBeInTheDocument();
  });
});

describe('RequestPage with a saved menu (STORE-FAST-01)', () => {
  it('fills in from the menu saved on the device, but sending waits for the live menu', async () => {
    saveStorefrontCopy(SHOP, storefrontDataSchema.parse(shop()), Date.now());
    let answer: (reply: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    renderWithProviders(
      <MemoryRouter>
        <RequestPage shopId={SHOP} />
      </MemoryRouter>,
    );
    await fillIn();
    const waiting = screen.getByRole('button', { name: 'Checking today’s menu…' });
    expect(waiting).toBeDisabled();

    answer(Response.json({ ...ok(shop()), version: '0.2.0', serverTime: '2026-11-30T12:00:00Z' }));
    expect(await screen.findByRole('button', { name: 'Place order and pay' })).toBeEnabled();
  });
});

describe('RequestPage with delivery (DELIVERY-01)', () => {
  const LINE = '9 Elm Rd, Mesa, AZ 85201';
  const delivers = (changes: Partial<StorefrontData['ordering']> = {}) => ({
    ...shop({ deliveryOn: true, deliveryFee: 800, deliveryNotes: [{ text: 'Delivery times are estimates.' }], termsRequired: false, questions: [], ...changes }),
    goods: [{ ...pie, allowInspirationPhotos: false }],
  });
  const start = async (
    data: StorefrontData,
    check: FakeReply | (() => FakeReply),
    submit: FakeReply | (() => FakeReply) = ok({ orderNumber: '1042', total: 6800 }),
    options: Parameters<typeof renderWithProviders>[1] = {},
    path = '/request',
  ) => {
    const mock = stubShop({ 'storefront.get': ok(data), 'order.submit': submit, 'delivery.check': check, 'invoice.get': ok(savedInvoice()) });
    renderWithProviders(<MemoryRouter initialEntries={[path]}><RequestRoutes /></MemoryRouter>, options);
    expect(await screen.findByRole('heading', { level: 1, name: 'Pickup or delivery' })).toBeInTheDocument();
    return mock;
  };
  const typeAddress = async () => {
    await userEvent.click(screen.getByRole('radio', { name: 'Delivery' }));
    await userEvent.type(screen.getByLabelText(/Street address/), '9 Elm Rd');
    await userEvent.type(screen.getByLabelText(/City/), 'Mesa');
    await userEvent.type(screen.getByLabelText(/State/), 'AZ');
    await userEvent.type(screen.getByLabelText(/ZIP code/), '85201');
  };
  const check = () => userEvent.click(screen.getByRole('button', { name: 'Check my address' }));
  const toReview = async (drop = false) => {
    await next();
    if (!drop) {
      await userEvent.click(screen.getByRole('button', { name: 'Next month' }));
      await userEvent.click(screen.getByRole('button', { name: 'Wednesday, December 2, available' }));
      await next();
    }
    await userEvent.type(screen.getByLabelText(/Your name/), 'Ada');
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
    await next();
    expect(screen.getByRole('heading', { level: 1, name: 'Check and send' })).toBeInTheDocument();
  };
  const place = () => userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
  const submitted = (mock: Awaited<ReturnType<typeof start>>) => sentRequests(mock).filter((request) => request.action === 'order.submit').map((request) => request.payload);

  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('checks the address first, then sends it with the fee and the ticked notes (%s mode)', async (colorScheme, accent) => {
    const mock = await start(delivers(), ok({ result: 'inside' }), undefined, { colorScheme, accent });
    expect(screen.getByText('Delivery is available in certain areas. Delivery is $8.00.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Delivery' }));
    await check();
    expect(sentRequests(mock).some((request) => request.action === 'delivery.check')).toBe(false);
    await typeAddress();
    await next();
    expect(screen.getByRole('alert')).toHaveTextContent(/Check your address first/);
    await check();
    expect(await screen.findByText('Good news, we deliver to you!')).toBeInTheDocument();
    expect(sentRequests(mock).find((request) => request.action === 'delivery.check')?.payload).toEqual({ address: LINE, dropId: '', website: '' });

    await toReview();
    expect(screen.getByText(`Delivery to ${LINE}`)).toBeInTheDocument();
    expect(screen.getByText('$68.00')).toBeInTheDocument();
    await place();
    expect(screen.getByRole('alert')).toHaveTextContent('Please read and tick the delivery notes.');
    expect(submitted(mock)).toEqual([]);
    await userEvent.click(screen.getByRole('checkbox'));
    await place();
    await waitFor(() => expect(submitted(mock)).toHaveLength(1));
    expect(submitted(mock)[0]).toMatchObject({ fulfillment: 'delivery', address: LINE, deliveryFee: 800, deliveryNotesAccepted: true });
  });

  it('turns delivery off for an address outside the area, until the address changes', async () => {
    await start(delivers(), ok({ result: 'outside' }));
    await typeAddress();
    await check();
    expect(await screen.findByText('We’re sorry, we don’t deliver there yet.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Delivery' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Pickup' })).toBeChecked();
    await userEvent.type(screen.getByLabelText(/Street address/), ' Apt 2');
    expect(screen.getByRole('radio', { name: 'Delivery' })).toBeEnabled();
    expect(screen.getByRole('radio', { name: 'Delivery' })).toBeChecked();
    expect(screen.queryByText('We’re sorry, we don’t deliver there yet.')).not.toBeInTheDocument();
  });

  it.each([
    [ok({ result: 'notFound' }), 'We couldn’t find that address.'],
    [ok({ result: 'unavailable' }), 'We can’t check addresses right now.'],
    [ok({ result: 'full' }), 'Delivery just filled up.'],
    [fail('INTERNAL', 'Broken'), 'We can’t check addresses right now.'],
  ])('explains any other answer and keeps the address (%#)', async (reply, words) => {
    const data = delivers();
    data.shop.contactEmail = 'hi@crumb.co';
    await start(data, reply);
    await typeAddress();
    await check();
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.getByLabelText(/Street address/)).toHaveValue('9 Elm Rd');
    expect(screen.queryAllByRole('link', { name: 'message the shop' })).toHaveLength(words.includes('find') ? 1 : 0);
    await next();
    expect(screen.getByRole('heading', { level: 1, name: 'Pickup or delivery' })).toBeInTheDocument();
  });

  it('lets the customer change the address on the last screen, checked again before sending', async () => {
    let result = 'inside';
    const mock = await start(delivers(), () => ok({ result }));
    await typeAddress();
    await check();
    await screen.findByText('Good news, we deliver to you!');
    await toReview();
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Change address' }));
    await userEvent.clear(screen.getByLabelText(/Street address/));
    await userEvent.type(screen.getByLabelText(/Street address/), '1 Far Rd');
    result = 'outside';
    await check();
    expect(await screen.findByText('We’re sorry, we don’t deliver there yet.')).toBeInTheDocument();
    await place();
    expect(submitted(mock)).toEqual([]);
    await userEvent.clear(screen.getByLabelText(/Street address/));
    await userEvent.type(screen.getByLabelText(/Street address/), '2 Near Rd');
    result = 'inside';
    await check();
    await userEvent.click(await screen.findByRole('button', { name: 'Use this address' }));
    expect(screen.getByText('Delivery to 2 Near Rd, Mesa, AZ 85201')).toBeInTheDocument();
    await place();
    await waitFor(() => expect(submitted(mock)).toHaveLength(1));
    expect(submitted(mock)[0]).toMatchObject({ address: '2 Near Rd, Mesa, AZ 85201' });
  });

  it('switches to pickup on the last screen, dropping the fee and the address', async () => {
    const mock = await start(delivers(), ok({ result: 'inside' }));
    await typeAddress();
    await check();
    await screen.findByText('Good news, we deliver to you!');
    await toReview();
    await userEvent.click(screen.getByRole('button', { name: 'Switch to pickup' }));
    expect(screen.queryByText('$68.00')).not.toBeInTheDocument();
    await place();
    await waitFor(() => expect(submitted(mock)).toHaveLength(1));
    expect(submitted(mock)[0]).toMatchObject({ fulfillment: 'pickup', address: '' });
    expect(submitted(mock)[0]).not.toHaveProperty('deliveryFee');
  });

  it('keeps everything typed when the shop script turns the delivery down', async () => {
    await start(delivers(), ok({ result: 'inside' }), fail('CONFLICT', 'Delivery just filled up. Pickup is still available.'));
    await typeAddress();
    await check();
    await screen.findByText('Good news, we deliver to you!');
    await toReview();
    await userEvent.click(screen.getByRole('checkbox'));
    await place();
    expect(await screen.findByRole('alert')).toHaveTextContent('Delivery just filled up. Pickup is still available.');
    expect(screen.getByText(`Delivery to ${LINE}`)).toBeInTheDocument();
    expect(screen.getByText('2 × Apple Pie')).toBeInTheDocument();
  });

  const drop = { dropId: 'd1', name: 'Holiday pies', message: '', state: 'open' as const, opensOn: '2026-11-28', closesOn: '2026-12-05', pickupDate: '2026-12-07', pickupFrom: '09:00', pickupUntil: '10:00', photoUrl: '', featured: [], theme: null };
  const withDrop = (full: boolean): StorefrontData => {
    const data = delivers({ deliveryOn: false });
    return { ...data, goods: [], drops: [{ ...drop, goods: data.goods, delivery: { fee: 0, full, from: '14:00', until: '16:00' } }] };
  };

  it('offers a drop’s own delivery, with its delivery time', async () => {
    writeSessionJson(`cart:${SHOP}:drop`, [{ goodId: 'pie', qty: 2, itemNote: '' }]);
    const mock = await start(withDrop(false), ok({ result: 'inside' }), ok({ orderNumber: '1043', total: 6000 }), {}, '/request?drop=d1');
    await typeAddress();
    await check();
    expect(await screen.findByText('Delivery is free.')).toBeInTheDocument();
    await toReview(true);
    expect(screen.getByText('Estimated delivery time: 2:00 PM to 4:00 PM')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox'));
    await place();
    expect(await screen.findByText(/Delivery is Monday, December 7/)).toHaveTextContent('between 2:00 PM and 4:00 PM');
    expect(submitted(mock)[0]).toMatchObject({ dropId: 'd1', fulfillment: 'delivery', deliveryFee: 0 });
    expect(sentRequests(mock).find((request) => request.action === 'delivery.check')?.payload).toMatchObject({ dropId: 'd1' });
  });

  it('shows a drop’s full delivery as pickup only', async () => {
    writeSessionJson(`cart:${SHOP}:drop`, [{ goodId: 'pie', qty: 2, itemNote: '' }]);
    await start(withDrop(true), ok({ result: 'inside' }), undefined, {}, '/request?drop=d1');
    expect(screen.getByRole('radio', { name: 'Delivery' })).toBeDisabled();
    expect(screen.getByText('Delivery is full. Pickup is still available.')).toBeInTheDocument();
  });
});
