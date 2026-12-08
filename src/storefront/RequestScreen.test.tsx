import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { fail, ok, sentRequests, stubShop, type FakeReply } from '../../tests/fakeShop';
import { buildShopTheme, DEFAULT_ACCENT } from '../logic/theme';
import { storefrontDataSchema, type PublicGood, type StorefrontData } from '../logic/storefrontContracts';
import { writeSessionJson } from '../storage';
import { RequestPage } from './RequestScreen';
import { saveStorefrontCopy } from './storefrontApi';

const shrink = vi.hoisted(() => vi.fn((file: Blob) => Promise.resolve(`/9j/${(file as File).name}`)));
vi.mock('../components/photo', async (original) => ({ ...(await original<object>()), shrinkPhoto: shrink }));

const SHOP = `AKfycb${'s'.repeat(60)}`;
const LONG = 'Extraordinarily '.repeat(12).trim();

const pie: PublicGood = {
  goodId: 'pie',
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
  allowInspirationPhotos: false,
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
  gallery: [],
  reviews: [],
  farmstand: null,
  ordering: {
    today: '2026-11-30',
    paymentPolicyDays: 0,
    rules: { paused, leadTimeDays: 0, maxOrdersPerDay: 1, bookingHorizonMonths: 3, blockedDates: [] },
    booked: [{ date: '2026-11-30', orders: 1, goods: {} }],
    questions: [{ questionId: 'q1', label: 'Pickup time', type: 'choice', options: ['Morning', 'Afternoon'], required: true, scope: 'all', scopeIds: [] }],
    pickupAddress: '12 Oak St',
    deliveryOn: true,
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

const open = (data: StorefrontData, submit: FakeReply | (() => FakeReply), options: Parameters<typeof renderWithProviders>[1] = {}) => {
  const mock = stubShop({ 'storefront.get': ok(data), 'order.submit': submit });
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
  expect(screen.getByText('12 Oak St')).toBeInTheDocument();
  await userEvent.click(screen.getByText('Delivery'));
  await next();
  expect(screen.getByRole('alert')).toHaveTextContent('Add the delivery address.');
  await userEvent.type(screen.getByLabelText(/Delivery address/), '9 Elm Rd');
  await next();

  expect(screen.getByRole('heading', { level: 1, name: 'A few details' })).toBeInTheDocument();
  await next();
  expect(screen.getByRole('alert')).toHaveTextContent('Answer “Pickup time”.');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: /Pickup time/ }), 'Morning');
  await userEvent.type(screen.getByLabelText('Anything else the baker should know?'), LONG);
  await onDetails();
  await next();

  expect(screen.getByRole('heading', { level: 1, name: 'How to reach you' })).toBeInTheDocument();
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
    expect(screen.getByText('Delivery to 9 Elm Rd')).toBeInTheDocument();
    expect(screen.getByText('2 × Apple Pie')).toBeInTheDocument();
    expect(screen.getAllByText('$60.00')).toHaveLength(2);

    expect(screen.getByText(/Your order will not be fulfilled until full payment/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoice' })).toBeInTheDocument();
    expect(screen.getByLabelText('Invoice address')).toHaveTextContent(`/#/i/${'K'.repeat(32)}`);
    expect(screen.getByLabelText('Payment prompt')).toHaveTextContent('"paymentPrompt":true');
    expect(screen.queryByRole('heading', { name: 'Order sent' })).not.toBeInTheDocument();

    const sent = sentRequests(mock).find((request) => request.action === 'order.submit');
    expect(sent?.payload).toMatchObject({
      customer: { name: 'Ada', email: 'ada@example.com', phone: '' },
      dueDate: '2026-12-02',
      fulfillment: 'delivery',
      address: '9 Elm Rd',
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
    open(shop(), ok({ orderNumber: '1042', total, orderToken: 'K'.repeat(32) }));
    await fillIn();
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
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
  });

  it('offers only pickup when delivery is off', async () => {
    open(shop({ deliveryOn: false }), ok({ orderNumber: '1', total: null }));
    await userEvent.click(await screen.findByRole('button', { name: 'Next month' }));
    await userEvent.click(screen.getByRole('button', { name: 'Wednesday, December 2, available' }));
    await next();
    expect(screen.getByText('12 Oak St')).toBeInTheDocument();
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

  it('offers no photos when no good in the request takes them', async () => {
    open(shop(), ok({ orderNumber: '1042', total: 6000 }));
    await fillIn(() => {
      expect(screen.queryByRole('button', { name: 'Add photos' })).not.toBeInTheDocument();
    });
  });
});


describe('RequestPage for a drop (BK-02)', () => {
  const drop = { dropId: 'd1', name: 'Holiday pies', message: '', state: 'open' as const, opensOn: '2026-11-28', closesOn: '2026-12-05', pickupDate: '2026-12-07', goods: [pie], photoUrl: '', featured: [], theme: null };
  const openDrop = (data: StorefrontData, submit: FakeReply = ok({ orderNumber: '1043', total: 6000, orderToken: 'D'.repeat(32) })) => {
    writeSessionJson(`cart:${SHOP}:drop`, [{ goodId: 'pie', qty: 2, itemNote: '' }]);
    const mock = stubShop({ 'storefront.get': ok(data), 'order.submit': submit });
    renderWithProviders(
      <MemoryRouter initialEntries={['/request?drop=d1']}>
        <RequestRoutes />
      </MemoryRouter>,
    );
    return mock;
  };

  it.each([false, true])('skips the day and pickup steps and goes straight to payment (test mode: %s)', async (testMode) => {
    const mock = openDrop({ ...shop(), testMode, goods: [], drops: [drop] });
    expect(await screen.findByRole('heading', { level: 1, name: 'A few details' })).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /Pickup time/ }), 'Morning');
    await next();
    await userEvent.type(screen.getByLabelText(/Your name/), 'Ada');
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
    await userEvent.click(screen.getByLabelText('I agree to the terms'));
    await next();
    expect(screen.getByText(/Your order will not be fulfilled until full payment/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Place order and pay' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoice' })).toBeInTheDocument();
    expect(screen.getByLabelText('Invoice address')).toHaveTextContent(`/#/i/${'D'.repeat(32)}`);
    expect(screen.getByLabelText('Payment prompt')).toHaveTextContent('"paymentPrompt":true');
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
