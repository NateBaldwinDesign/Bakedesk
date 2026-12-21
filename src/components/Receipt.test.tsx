import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { PrintReceipt, type ReceiptData } from './Receipt';

const LONG = 'Extraordinarily '.repeat(12).trim();

const receipt = (changes: Partial<ReceiptData> = {}): ReceiptData => ({
  shopName: 'Crumb & Co',
  orderNumber: 'BD-1042',
  customerName: 'Ada Lovelace',
  lines: [{ goodName: 'Sourdough', variant: 'Large', qty: 2, lineTotal: 2400, itemNote: 'Sliced please' }],
  subtotal: 2400,
  adjustments: [{ name: 'Friend discount', amount: -400 }],
  total: 2000,
  payments: [{ date: '2026-12-01', amount: 1000, method: 'Venmo' }],
  amountPaid: 1000,
  balanceDue: 1000,
  ...changes,
});

afterEach(() => vi.restoreAllMocks());

describe('PrintReceipt', () => {
  it.each(['light', 'dark'] as const)('adds the receipt and opens printing, in %s mode', async (colorScheme) => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderWithProviders(<PrintReceipt label="Print receipt" receipt={receipt()} />, { colorScheme, accent: '#2255aa' });
    expect(screen.queryByRole('article', { name: 'Receipt' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Print receipt' }));
    expect(print).toHaveBeenCalledTimes(1);
    const paper = screen.getByRole('article', { name: 'Receipt' });
    expect(within(paper).getByText('Crumb & Co')).toBeInTheDocument();
    expect(within(paper).getByText('Order BD-1042 · Ada Lovelace')).toBeInTheDocument();
    expect(within(paper).getByText('2 × Sourdough (Large)')).toBeInTheDocument();
    expect(within(paper).getByText('Friend discount')).toBeInTheDocument();
    expect(within(paper).getByText('−$4.00')).toBeInTheDocument();
    expect(within(paper).getByText('Tuesday, December 1 · Venmo')).toBeInTheDocument();
    expect(within(paper).getByText('Balance due')).toBeInTheDocument();
    expect(within(paper).getAllByText('$10.00')).toHaveLength(3);
    expect(document.body).toHaveClass('bd-receipt-printing');

    await userEvent.click(screen.getByRole('button', { name: 'Print receipt' }));
    expect(print).toHaveBeenCalledTimes(2);
  });

  it('says Paid in full, and keeps very long names', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => {});
    renderWithProviders(
      <PrintReceipt
        label="Print receipt"
        receipt={receipt({
          customerName: LONG,
          lines: [{ goodName: LONG, variant: '', qty: 1, lineTotal: null, itemNote: '' }],
          payments: [{ date: null, amount: 2000 }],
          amountPaid: 2000,
          balanceDue: 0,
        })}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Print receipt' }));
    const paper = screen.getByRole('article', { name: 'Receipt' });
    expect(within(paper).getByText(`1 × ${LONG}`)).toBeInTheDocument();
    expect(within(paper).getByText('Not priced')).toBeInTheDocument();
    expect(within(paper).getByText('Payment')).toBeInTheDocument();
    expect(within(paper).getByText('Paid in full')).toBeInTheDocument();
  });

  it('explains when the Home Screen app does not open the print sheet (PRINT-FIX-01)', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: query === '(display-mode: standalone)', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    vi.spyOn(window, 'print').mockImplementation(() => {});
    renderWithProviders(<PrintReceipt label="Print receipt" receipt={receipt()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Print receipt' }));
    expect(await screen.findByText('Your iPhone didn’t open the print sheet', {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it('takes the print class off the page when it goes away', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const view = renderWithProviders(<PrintReceipt label="Print receipt" receipt={receipt()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Print receipt' }));
    view.unmount();
    expect(document.body).not.toHaveClass('bd-receipt-printing');
  });
});
