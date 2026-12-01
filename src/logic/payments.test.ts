import { describe, expect, it } from 'vitest';
import { statusAfterInvoice, statusAfterPayments } from './payments';

const money = { total: 3000, deposit: 1500 };

describe('statusAfterPayments', () => {
  it('moves Pending Deposit to Confirmed when the deposit is reached', () => {
    expect(statusAfterPayments('Pending Deposit', { ...money, before: 0, after: 1000 })).toBe('Pending Deposit');
    expect(statusAfterPayments('Pending Deposit', { ...money, before: 1000, after: 1500 })).toBe('Confirmed');
  });

  it('moves an order to Paid when the total is reached, from Request, Pending Deposit or Confirmed', () => {
    expect(statusAfterPayments('Request', { ...money, before: 0, after: 3000 })).toBe('Paid');
    expect(statusAfterPayments('Pending Deposit', { ...money, before: 0, after: 3500 })).toBe('Paid');
    expect(statusAfterPayments('Confirmed', { ...money, before: 1500, after: 3000 })).toBe('Paid');
  });

  it('confirms a Request once the deposit is paid', () => {
    expect(statusAfterPayments('Request', { ...money, before: 0, after: 1500 })).toBe('Confirmed');
  });

  it('confirms on any payment when there is no deposit or no total yet', () => {
    expect(statusAfterPayments('Pending Deposit', { total: 3000, deposit: 0, before: 0, after: 100 })).toBe('Confirmed');
    expect(statusAfterPayments('Request', { total: null, deposit: null, before: 0, after: 100 })).toBe('Confirmed');
  });

  it('never changes Complete or Canceled orders', () => {
    expect(statusAfterPayments('Complete', { ...money, before: 3000, after: 0 })).toBe('Complete');
    expect(statusAfterPayments('Canceled', { ...money, before: 0, after: 3000 })).toBe('Canceled');
  });

  it('moves Paid back when a payment is removed', () => {
    expect(statusAfterPayments('Paid', { ...money, before: 3000, after: 2000 })).toBe('Confirmed');
    expect(statusAfterPayments('Paid', { ...money, before: 3000, after: 1000 })).toBe('Pending Deposit');
    expect(statusAfterPayments('Paid', { total: 3000, deposit: 0, before: 3000, after: 0 })).toBe('Confirmed');
  });

  it('moves Confirmed back only when the removed payment had reached the deposit', () => {
    expect(statusAfterPayments('Confirmed', { ...money, before: 1500, after: 500 })).toBe('Pending Deposit');
    // Confirmed by hand ("Already agreed") before any deposit: removing a small payment keeps it Confirmed.
    expect(statusAfterPayments('Confirmed', { ...money, before: 500, after: 0 })).toBe('Confirmed');
  });

  it('leaves Paid alone when a removal still covers the total', () => {
    expect(statusAfterPayments('Paid', { ...money, before: 3500, after: 3000 })).toBe('Paid');
  });
});

describe('statusAfterInvoice', () => {
  it('moves a Request to Pending Deposit, or Confirmed when no deposit is needed', () => {
    expect(statusAfterInvoice('Request', { ...money, paid: 0 })).toBe('Pending Deposit');
    expect(statusAfterInvoice('Request', { total: 3000, deposit: 0, paid: 0 })).toBe('Confirmed');
  });

  it('counts payments already recorded', () => {
    expect(statusAfterInvoice('Request', { ...money, paid: 1500 })).toBe('Confirmed');
    expect(statusAfterInvoice('Request', { ...money, paid: 3000 })).toBe('Paid');
  });

  it('keeps any other status when the invoice is sent again', () => {
    expect(statusAfterInvoice('Pending Deposit', { ...money, paid: 0 })).toBe('Pending Deposit');
    expect(statusAfterInvoice('Confirmed', { ...money, paid: 0 })).toBe('Confirmed');
  });
});
