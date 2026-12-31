import { describe, expect, it } from 'vitest';
import { amountDueNow, bareHandle, customerCanCancel, paymentLink } from './invoice';

describe('amountDueNow', () => {
  it('asks for the full remaining balance regardless of a legacy deposit', () => {
    expect(amountDueNow({ total: 6000, deposit: 2000, paid: 0 })).toBe(6000);
    expect(amountDueNow({ total: 6000, deposit: 2000, paid: 500 })).toBe(5500);
    expect(amountDueNow({ total: 6000, deposit: 2000, paid: 2000 })).toBe(4000);
  });

  it('asks for the whole total when there is no deposit, and nothing once paid', () => {
    expect(amountDueNow({ total: 6000, deposit: null, paid: 0 })).toBe(6000);
    expect(amountDueNow({ total: 6000, deposit: 0, paid: 6000 })).toBe(0);
    expect(amountDueNow({ total: 6000, deposit: 2000, paid: 7000 })).toBe(0);
  });

  it('has no amount before the order is priced', () => {
    expect(amountDueNow({ total: null, deposit: null, paid: 0 })).toBeNull();
  });
});

describe('customerCanCancel', () => {
  it('allows a request or an unpaid pending order', () => {
    expect(customerCanCancel('Request', 0)).toBe(true);
    expect(customerCanCancel('Pending Deposit', 0)).toBe(true);
  });

  it('refuses once something is paid or the order is confirmed', () => {
    expect(customerCanCancel('Pending Deposit', 100)).toBe(false);
    expect(customerCanCancel('Confirmed', 0)).toBe(false);
    expect(customerCanCancel('Canceled', 0)).toBe(false);
  });
});

describe('paymentLink', () => {
  it('leaves out the amount for a tip (DELIVERY-01)', () => {
    expect(paymentLink('cashapp', '$crumbs', null, 'Tip')).toBe('https://cash.app/$crumbs');
    expect(paymentLink('paypal', 'crumbs', null, 'Tip')).toBe('https://paypal.me/crumbs');
    expect(paymentLink('venmo', '@crumbs', null, 'Tip')).not.toContain('amount');
  });

  it('fills in the amount for each app', () => {
    expect(paymentLink('venmo', '@Sweet-Crumbs', 2050, 'Order 1001')).toBe(
      'https://venmo.com/Sweet-Crumbs?txn=pay&amount=20.50&note=Order%201001',
    );
    expect(paymentLink('cashapp', '$crumbs', 2050, 'x')).toBe('https://cash.app/$crumbs/20.50');
    expect(paymentLink('paypal', 'https://paypal.me/crumbs/', 2050, 'x')).toBe('https://paypal.me/crumbs/20.50');
  });

  it('gives no link for Zelle or a handle that could change the address', () => {
    expect(paymentLink('zelle', 'me@example.com', 2050, 'x')).toBeNull();
    expect(paymentLink('venmo', 'evil.com/x?y', 2050, 'x')).toBeNull();
    expect(bareHandle('cashapp', '')).toBe('');
  });
});
