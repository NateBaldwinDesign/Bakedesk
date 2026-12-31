import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notifications } from '@mantine/notifications';
import { MemoryRouter } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop, type FakeReply } from '../../../tests/fakeShop';
import type { Drop } from '../../logic/dropContracts';
import type { DropRecipient } from '../../logic/dropEmailContracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { DropEmailSheet } from './DropEmailSheet';

const SHOP = `AKfycb${'d'.repeat(60)}`;
const drop: Drop = {
  dropId: 'd1', name: 'Holiday pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-11-28', closesOn: '2026-12-05',
  goods: [], ended: false, photoUrl: '', colors: null, pickupFrom: '14:00', pickupUntil: '16:00',
};
const person = (changes: Partial<DropRecipient>): DropRecipient => ({
  orderId: 'o1', orderNumber: 'BD-1001', customerName: 'Ada Lovelace', hasEmail: true, dueDate: '2026-12-07', dueTime: '', delivery: false,
  reminderSentAt: '', readySentAt: '', ...changes,
});
const people = [
  person({ readySentAt: '2026-12-07T13:00:00Z' }),
  person({ orderId: 'o2', orderNumber: 'BD-1002', customerName: 'Grace Hopper' }),
  person({ orderId: 'o3', orderNumber: 'BD-1003', customerName: 'Mary Phone', hasEmail: false }),
];
const recipients = (list = people) => ok({ recipients: list, today: '2026-12-07' });
const sentTo = (...ids: string[]) => ok({ results: ids.map((orderId) => ({ orderId, email: 'sent' })) });

const open = (replies: Record<string, FakeReply | (() => FakeReply)> = {}, options: Parameters<typeof renderWithProviders>[1] = {}) => {
  const shop = stubShop({
    'drops.recipients': recipients(),
    'settings.get': ok({ settings: { business_name: 'Crumb & Co' }, accentColor: DEFAULT_ACCENT, accentInvalid: false, theme: buildShopTheme(DEFAULT_ACCENT) }),
    'emails.today': ok({ left: 80 }),
    'drops.emailCustomers': sentTo('o1', 'o2'),
    ...replies,
  });
  const onClose = vi.fn();
  const onDropSaved = vi.fn();
  renderWithProviders(
    <MemoryRouter>
      <form onSubmit={onDropSaved}>
        <DropEmailSheet shopId={SHOP} drop={drop} onClose={onClose} />
      </form>
    </MemoryRouter>,
    options,
  );
  const sends = () => sentRequests(shop).filter((request) => request.action === 'drops.emailCustomers').map((request) => request.payload as { requestId: string });
  return { onClose, onDropSaved, sends };
};
const click = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));
const preview = () => screen.getByTitle('Email preview').getAttribute('srcdoc') ?? '';

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Email a drop’s customers (DROP-PICKUP-01)', () => {
  it.each(['light', 'dark'] as const)('shows the whole email and the emails left before anything is sent, in %s mode', async (colorScheme) => {
    const { onClose, onDropSaved, sends } = open({}, { colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('radio', { name: 'Pickup is ready' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: /Add a message/ })).toHaveValue('');
    expect(screen.getByRole('checkbox', { name: 'Ada Lovelace' })).toBeChecked();
    expect(screen.getByText(/BD-1001 · Ready email sent/)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Mary Phone' })).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: /Add a message/ }), 'In the pre-order cabinet outside.');
    await click('Send');
    expect(await screen.findByText('You have 80 emails left today. After this you’ll have 78.')).toBeInTheDocument();
    expect(await screen.findByTitle('Email preview')).toHaveAttribute('sandbox', '');
    expect(preview()).toContain('In the pre-order cabinet outside.');
    expect(preview()).toContain('2:00 PM');
    expect(preview()).toContain('4:00 PM');
    expect(sends()).toEqual([]);
    await click('Send to 2 customers');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sends()).toEqual([
      expect.objectContaining({ dropId: 'd1', orderIds: ['o1', 'o2'], kind: 'ready', message: 'In the pre-order cabinet outside.' }),
    ]);
    expect(await screen.findByText('Emailed 2 customers')).toBeInTheDocument();
    expect(onDropSaved).not.toHaveBeenCalled();
  });

  it('goes back with everything kept, so a mistake can be fixed', async () => {
    const { sends } = open();
    await userEvent.type(await screen.findByRole('textbox', { name: /Add a message/ }), 'Nock please');
    await click('Send');
    await click('Go back');
    expect(screen.getByRole('textbox', { name: /Add a message/ })).toHaveValue('Nock please');
    expect(sends()).toEqual([]);
  });

  it('needs words for an own message, and can go to one person', async () => {
    const { sends } = open({ 'drops.emailCustomers': sentTo('o2') });
    await userEvent.click(await screen.findByRole('radio', { name: 'Your own message' }));
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: /Your message/ }), 'Please knock.');
    await click('Clear all');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Grace Hopper' }));
    await click('Send');
    await click('Send to 1 customer');
    await waitFor(() => expect(sends()).toEqual([expect.objectContaining({ orderIds: ['o2'], kind: 'message' })]));
  });

  it.each([
    { left: 1, words: 'Not enough emails left today', blocked: true },
    { left: 11, words: 'Few emails left after this', blocked: false },
  ])('warns with $left emails left', async ({ left, words, blocked }) => {
    open({ 'emails.today': ok({ left }) });
    await click('Send');
    expect(await screen.findByText(words)).toBeInTheDocument();
    await screen.findByTitle('Email preview');
    const send = screen.getByRole('button', { name: 'Send to 2 customers' });
    if (blocked) expect(send).toBeDisabled();
    else expect(send).toBeEnabled();
  });

  it('sends the same request ID when pressed again after an error, and a new one after an edit', async () => {
    const { sends } = open({ 'drops.emailCustomers': fail('CONFLICT', 'One of these orders was canceled.') });
    await click('Send');
    await click('Send to 2 customers');
    expect(await screen.findByText(/One of these orders was canceled/)).toBeInTheDocument();
    await click('Send to 2 customers');
    await waitFor(() => expect(sends()).toHaveLength(2));
    await click('Go back');
    await userEvent.type(screen.getByRole('textbox', { name: /Add a message/ }), 'Hi');
    await click('Send');
    await click('Send to 2 customers');
    await waitFor(() => expect(sends()).toHaveLength(3));
    const [one, two, three] = sends().map((payload) => payload.requestId);
    expect(two).toBe(one);
    expect(three).not.toBe(one);
  });

  it('names the customers whose email failed', async () => {
    const { onClose } = open({ 'drops.emailCustomers': ok({ results: [{ orderId: 'o1', email: 'sent' }, { orderId: 'o2', email: 'failed' }] }) });
    await click('Send');
    await click('Send to 2 customers');
    expect(await screen.findByText('1 customer didn’t get the email')).toBeInTheDocument();
    const item = within(screen.getByRole('list')).getByRole('listitem');
    expect(item).toHaveTextContent('Grace Hopper, order BD-1002');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('says so when nobody has paid yet', async () => {
    open({ 'drops.recipients': recipients([]) });
    expect(await screen.findByText(/nobody to email yet/)).toBeInTheDocument();
  });

  it('asks for the newest shop script when the shop doesn’t know the action', async () => {
    open({ 'drops.recipients': fail('NOT_FOUND', 'Unknown action') });
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
  });

  it('can’t send while offline', async () => {
    open();
    await screen.findByRole('radio', { name: 'Pickup is ready' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    expect(await screen.findByText(/You’re offline/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    vi.restoreAllMocks();
    window.dispatchEvent(new Event('online'));
  });

  it('previews the pickup place, and says so when some orders are deliveries (DELIVERY-01)', async () => {
    open({
      'drops.recipients': recipients([people[0], person({ orderId: 'o2', customerName: 'Grace Hopper', delivery: true })]),
      'settings.get': ok({ settings: { business_name: 'Crumb & Co', default_pickup_address: '1 Main St', pickup_instructions: 'Please knock.' }, accentColor: DEFAULT_ACCENT, accentInvalid: false, theme: buildShopTheme(DEFAULT_ACCENT) }),
    });
    await screen.findByRole('radio', { name: 'Pickup is ready' });
    await click('Send');
    await waitFor(() => expect(preview()).toContain('1 Main St'));
    expect(preview()).toContain('Please knock.');
    expect(screen.getByText(/Delivery customers see the delivery time/)).toBeInTheDocument();
  });
});
