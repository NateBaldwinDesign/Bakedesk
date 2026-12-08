import { describe, expect, it } from 'vitest';
import { paymentDeadline, paymentOverdue, paymentPolicyDays } from './paymentDeadline';
import { fullyPaid, paymentStatus, statusAfterInvoice, statusAfterPayments } from './payments';

describe('payment policy', () => {
  it('uses calendar days across month, year and daylight-saving boundaries', () => {
    expect(paymentDeadline('2026-12-10', 3)).toBe('2026-12-07');
    expect(paymentDeadline('2027-01-02', 3)).toBe('2026-12-30');
    expect(paymentDeadline('2026-03-09', 3)).toBe('2026-03-06');
    expect(paymentDeadline('2026-11-02', 3)).toBe('2026-10-30');
    expect(paymentDeadline('2026-12-10', 0)).toBe('2026-12-10');
  });

  it('keeps the complete deadline day and never guesses a legacy deadline', () => {
    expect(paymentOverdue('2026-12-07', '2026-12-07')).toBe(false);
    expect(paymentOverdue('2026-12-07', '2026-12-08')).toBe(true);
    expect(paymentOverdue(null, '2026-12-08')).toBe(false);
  });

  it('uses the default only for missing or invalid saved policy values', () => {
    expect(paymentPolicyDays(undefined)).toBe(3);
    expect(paymentPolicyDays('0')).toBe(0);
    expect(paymentPolicyDays('14')).toBe(14);
    expect(paymentPolicyDays('-1')).toBe(3);
    expect(paymentPolicyDays('1.5')).toBe(3);
  });
});

describe('paid-before-fulfillment', () => {
  it('never counts partial payments, unknown prices or zero totals as paid', () => {
    expect(fullyPaid(3000, 2999)).toBe(false);
    expect(fullyPaid(3000, 3000)).toBe(true);
    expect(fullyPaid(3000, 3500)).toBe(true);
    expect(fullyPaid(null, 3000)).toBe(false);
    expect(fullyPaid(0, 0)).toBe(false);
    expect(statusAfterPayments('Request', { total: 3000, deposit: 1500, before: 0, after: 1500 })).toBe('Request');
    expect(statusAfterInvoice('Request', { total: 3000, deposit: 0, paid: 0 })).toBe('Request');
  });

  it('normalizes legacy unfinished statuses without rewriting completed history', () => {
    expect(paymentStatus('Confirmed', 3000, 1500)).toBe('Request');
    expect(paymentStatus('Paid', 4000, 3000)).toBe('Request');
    expect(paymentStatus('Pending Deposit', 3000, 3000)).toBe('Paid');
    expect(paymentStatus('Complete', 3000, 0)).toBe('Complete');
    expect(paymentStatus('Canceled', 3000, 3000)).toBe('Canceled');
  });
});
