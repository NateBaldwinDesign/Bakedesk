import { describe, expect, it } from 'vitest';
import { balanceOwed, completesToday } from './autoComplete';

describe('completesToday (BK-01)', () => {
  const today = '2026-12-02';

  it('completes only Paid orders with full verified payment after the due date', () => {
    expect(completesToday({ status: 'Paid', dueDate: '2026-12-01', total: 3000, amountPaid: 3000 }, today)).toBe(true);
    expect(completesToday({ status: 'Confirmed', dueDate: '2026-11-15', total: 3000, amountPaid: 1000 }, today)).toBe(false);
    expect(completesToday({ status: 'Paid', dueDate: '2026-12-01', total: 3000, amountPaid: 2999 }, today)).toBe(false);
  });

  it('waits until the due date has passed', () => {
    expect(completesToday({ status: 'Paid', dueDate: '2026-12-02' }, today)).toBe(false);
    expect(completesToday({ status: 'Paid', dueDate: '2026-12-03' }, today)).toBe(false);
  });

  it('leaves requests, unpaid, finished, canceled and undated orders alone', () => {
    for (const status of ['Request', 'Pending Deposit', 'Complete', 'Canceled'] as const) {
      expect(completesToday({ status, dueDate: '2026-11-01' }, today)).toBe(false);
    }
    expect(completesToday({ status: 'Paid', dueDate: null }, today)).toBe(false);
  });
});

describe('balanceOwed (BK-01)', () => {
  it('flags a complete order with money still owed', () => {
    expect(balanceOwed({ status: 'Complete', balanceDue: 1500 })).toBe(true);
  });

  it('ignores paid, unpriced and still-open orders', () => {
    expect(balanceOwed({ status: 'Complete', balanceDue: 0 })).toBe(false);
    expect(balanceOwed({ status: 'Complete', balanceDue: null })).toBe(false);
    expect(balanceOwed({ status: 'Confirmed', balanceDue: 1500 })).toBe(false);
  });
});
