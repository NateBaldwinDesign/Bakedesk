import { describe, expect, it } from 'vitest';
import { statusAfterInvoice, statusAfterPayments } from './payments';

const money = { total: 3000, deposit: 1500 };

describe('statusAfterPayments', () => {
  it('keeps partial payments in Requests even when a legacy deposit is reached', () => {
    expect(statusAfterPayments('Pending Deposit', { ...money, before: 0, after: 1000 })).toBe('Request');
    expect(statusAfterPayments('Pending Deposit', { ...money, before: 1000, after: 1500 })).toBe('Request');
  });

  it('moves an order to Paid when the total is reached, from Request, Pending Deposit or Confirmed', () => {
    expect(statusAfterPayments('Request', { ...money, before: 0, after: 3000 })).toBe('Paid');
    expect(statusAfterPayments('Pending Deposit', { ...money, before: 0, after: 3500 })).toBe('Paid');
    expect(statusAfterPayments('Confirmed', { ...money, before: 1500, after: 3000 })).toBe('Paid');
  });

  it('does not confirm a Request from a deposit', () => {
    expect(statusAfterPayments('Request', { ...money, before: 0, after: 1500 })).toBe('Request');
  });

  it('keeps partial and unpriced orders unresolved regardless of deposit policy', () => {
    expect(statusAfterPayments('Pending Deposit', { total: 3000, deposit: 0, before: 0, after: 100 })).toBe('Request');
    expect(statusAfterPayments('Request', { total: null, deposit: null, before: 0, after: 100 })).toBe('Request');
  });

  it('never changes Complete or Canceled orders', () => {
    expect(statusAfterPayments('Complete', { ...money, before: 3000, after: 0 })).toBe('Complete');
    expect(statusAfterPayments('Canceled', { ...money, before: 0, after: 3000 })).toBe('Canceled');
  });

  it('moves Paid back when a payment is removed', () => {
    expect(statusAfterPayments('Paid', { ...money, before: 3000, after: 2000 })).toBe('Request');
    expect(statusAfterPayments('Paid', { ...money, before: 3000, after: 1000 })).toBe('Request');
    expect(statusAfterPayments('Paid', { total: 3000, deposit: 0, before: 3000, after: 0 })).toBe('Request');
  });

  it('does not treat a legacy Confirmed label as payment proof', () => {
    expect(statusAfterPayments('Confirmed', { ...money, before: 1500, after: 500 })).toBe('Request');
    expect(statusAfterPayments('Confirmed', { ...money, before: 500, after: 0 })).toBe('Request');
  });

  it('leaves Paid alone when a removal still covers the total', () => {
    expect(statusAfterPayments('Paid', { ...money, before: 3500, after: 3000 })).toBe('Paid');
  });
});

describe('statusAfterInvoice', () => {
  it('keeps an unpaid Request in Requests after invoice issuance', () => {
    expect(statusAfterInvoice('Request', { ...money, paid: 0 })).toBe('Request');
    expect(statusAfterInvoice('Request', { total: 3000, deposit: 0, paid: 0 })).toBe('Request');
  });

  it('counts payments already recorded', () => {
    expect(statusAfterInvoice('Request', { ...money, paid: 1500 })).toBe('Request');
    expect(statusAfterInvoice('Request', { ...money, paid: 3000 })).toBe('Paid');
  });

  it('classifies unpaid legacy statuses as Requests when reissuing an invoice', () => {
    expect(statusAfterInvoice('Pending Deposit', { ...money, paid: 0 })).toBe('Request');
    expect(statusAfterInvoice('Confirmed', { ...money, paid: 0 })).toBe('Request');
  });
});
