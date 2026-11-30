import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { OrderDetail } from '../../logic/orderContracts';
import { saveSessionToken } from '../auth/session';
import { OrderDetailScreen } from './OrderDetailScreen';

const SHOP = `AKfycb${'f'.repeat(60)}`;

const detail = (changes: Partial<OrderDetail> = {}): OrderDetail => ({
  orderId: 'o1',
  orderNumber: '1001',
  status: 'Pending Deposit',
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
  photoCount: 2,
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
  invoiceSentAt: '',
  customerMarkedPaidAt: '2026-12-02 10:00',
  ...changes,
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/orders/o1']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/orders/:orderId" element={<OrderDetailScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('OrderDetailScreen', () => {
  it.each(['light', 'dark'] as const)('shows the whole order in %s mode', async (colorScheme) => {
    stubShop({ 'orders.get': ok(detail()) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByRole('heading', { name: 'Order 1001' })).toBeInTheDocument();
    expect(screen.getByText('Pending Deposit')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Orders' })).toHaveAttribute('href', '/admin/orders');
    expect(screen.getByText('The customer says they sent payment')).toBeInTheDocument();

    const customer = screen.getByRole('region', { name: 'Customer' });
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
    expect(within(totals).getByText('$15.00')).toBeInTheDocument();
    expect(within(totals).getByText('$20.00')).toBeInTheDocument();

    expect(screen.getByText('Peanuts')).toBeInTheDocument();
    expect(screen.getByText('Please write Happy Birthday.')).toBeInTheDocument();
    expect(screen.getByText('The customer sent 2 photos.')).toBeInTheDocument();
    const payments = screen.getByRole('region', { name: 'Payments' });
    expect(within(payments).getByText('Tuesday, December 1 · Venmo')).toBeInTheDocument();
  });

  it('handles an unpriced pickup order with no items or payments', async () => {
    stubShop({
      'orders.get': ok(
        detail({ fulfillment: 'pickup', lines: [], subtotal: null, total: null, balanceDue: null, adjustments: [], payments: [], amountPaid: 0, customerMarkedPaidAt: '', answers: [], customerNotes: '', internalNotes: '', photoCount: 0 }),
      ),
    });
    renderScreen();
    expect(await screen.findByText('Pickup')).toBeInTheDocument();
    expect(screen.getByText('No items yet.')).toBeInTheDocument();
    expect(screen.getByText('No payments recorded yet.')).toBeInTheDocument();
    expect(screen.getAllByText('Not priced yet').length).toBeGreaterThan(0);
    expect(screen.queryByText('The customer says they sent payment')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Notes' })).not.toBeInTheDocument();
  });

  it('says when the order is not found', async () => {
    stubShop({ 'orders.get': fail('NOT_FOUND', 'No order o1.') });
    renderScreen();
    expect(await screen.findByText('Order not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Orders' })).toBeInTheDocument();
  });

  it('shows an error with Try again', async () => {
    stubShop({ 'orders.get': fail('SERVER', 'The Orders tab is missing.') });
    renderScreen();
    expect(screen.getByLabelText('Loading the order')).toBeInTheDocument();
    expect(await screen.findByText('Couldn’t load this order', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
