import { describe, expect, it } from 'vitest';
import { pickupReadyDue, remindersDue, textReminderReasons, type ReminderFacts, type TextReminderFacts } from './reminders';

const TODAY = '2026-12-01';
const NOW = new Date('2026-12-01T15:00:00Z');
const ON = { balance: true, pickup: true };

const order = (facts: Partial<ReminderFacts> = {}): ReminderFacts => ({
  status: 'Request',
  dueDate: '2026-12-03',
  balanceDue: 2000,
  invoiceSent: true,
  balanceRemindedAt: '',
  pickupRemindedAt: '',
  paymentDueDate: '2026-12-02',
  paymentRemindedAt: '',
  ...facts,
});

describe('pickupReadyDue (DROP-PICKUP-01)', () => {
  const ready = { status: 'Paid', dueDate: TODAY, balanceDue: 0, dropId: 'd1', readySentAt: '' } as const;

  it('is due once, on pickup day, for a fully paid drop order', () => {
    expect(pickupReadyDue(ready, TODAY, ON)).toBe(true);
    expect(pickupReadyDue({ ...ready, readySentAt: '2026-12-01T15:00:00Z' }, TODAY, ON)).toBe(false);
    expect(pickupReadyDue({ ...ready, dueDate: '2026-12-02' }, TODAY, ON)).toBe(false);
    expect(pickupReadyDue({ ...ready, status: 'Request' }, TODAY, ON)).toBe(false);
    expect(pickupReadyDue({ ...ready, balanceDue: 100 }, TODAY, ON)).toBe(false);
    expect(pickupReadyDue({ ...ready, dropId: '' }, TODAY, ON)).toBe(false);
    expect(pickupReadyDue(ready, TODAY, { pickup: false })).toBe(false);
  });
});

describe('remindersDue', () => {
  it('uses the saved payment deadline for Requests, once, without reminding unpaid customers about pickup', () => {
    const request = order({ status: 'Request', dueDate: '2026-12-05', paymentDueDate: '2026-12-02', paymentRemindedAt: '' });
    expect(remindersDue(request, TODAY, NOW, ON)).toEqual(['balance']);
    expect(remindersDue({ ...request, paymentRemindedAt: NOW.toISOString() }, TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue({ ...request, paymentDueDate: null }, TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue({ ...request, dueDate: '2026-12-02', paymentDueDate: '2026-11-29' }, TODAY, NOW, ON)).toEqual([]);
  });
  it('reminds the day before the saved payment deadline and retries only through the due day', () => {
    expect(remindersDue(order(), TODAY, NOW, ON)).toEqual(['balance']);
    expect(remindersDue(order({ paymentDueDate: TODAY }), TODAY, NOW, ON)).toEqual(['balance']);
    expect(remindersDue(order({ paymentDueDate: '2026-12-03' }), TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue(order({ paymentDueDate: '2026-11-30' }), TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue(order({ dueDate: '2026-11-30' }), TODAY, NOW, ON)).toEqual([]);
  });

  it('skips the balance reminder when nothing is owed or the invoice was never sent', () => {
    expect(remindersDue(order({ balanceDue: 0 }), TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue(order({ balanceDue: null }), TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue(order({ invoiceSent: false }), TODAY, NOW, ON)).toEqual([]);
  });

  it('uses the new once-per-deadline stamp without reinterpreting legacy balance reminders', () => {
    expect(remindersDue(order({ paymentRemindedAt: '2026-11-30T15:00:00Z' }), TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue(order({ balanceRemindedAt: '2026-11-29T15:00:09Z' }), TODAY, NOW, ON)).toEqual(['balance']);
  });

  it('reminds about pickup the day before, once', () => {
    const tomorrow = order({ status: 'Paid', dueDate: '2026-12-02', balanceDue: 0 });
    expect(remindersDue(tomorrow, TODAY, NOW, ON)).toEqual(['pickup']);
    expect(remindersDue({ ...tomorrow, pickupRemindedAt: '2026-12-01T15:00:00Z' }, TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue({ ...tomorrow, balanceDue: -100 }, TODAY, NOW, ON)).toEqual(['pickup']);
    expect(remindersDue(order({ dueDate: '2026-12-02' }), TODAY, NOW, ON)).toEqual(['balance']);
  });

  it('skips canceled and complete orders, but keeps Requests eligible for payment reminders', () => {
    for (const status of ['Canceled', 'Complete'] as const) {
      expect(remindersDue(order({ status, dueDate: '2026-12-02' }), TODAY, NOW, ON)).toEqual([]);
    }
    expect(remindersDue(order({ status: 'Paid', dueDate: '2026-12-02', balanceDue: 0 }), TODAY, NOW, ON)).toEqual(['pickup']);
    expect(remindersDue(order({ status: 'Request' }), TODAY, NOW, ON)).toEqual(['balance']);
  });

  it('follows the owner’s switches and skips orders with no date', () => {
    const both = order({ dueDate: '2026-12-02' });
    expect(remindersDue(both, TODAY, NOW, { balance: false, pickup: true })).toEqual([]);
    expect(remindersDue(both, TODAY, NOW, { balance: true, pickup: false })).toEqual(['balance']);
    expect(remindersDue(order({ dueDate: null }), TODAY, NOW, ON)).toEqual([]);
  });
});

describe('textReminderReasons (OR-02)', () => {
  const facts = (more: Partial<TextReminderFacts> = {}): TextReminderFacts => ({
    status: 'Confirmed',
    dueDate: '2026-12-20',
    balanceDue: 0,
    ...more,
  });

  it('finds nothing for a paid order that isn’t due soon', () => {
    expect(textReminderReasons(facts({ status: 'Paid' }), TODAY)).toEqual([]);
    expect(textReminderReasons(facts(), TODAY)).toEqual([]);
  });

  it('flags an unpaid deposit and a balance still owed', () => {
    expect(textReminderReasons(facts({ status: 'Pending Deposit', balanceDue: 5000 }), TODAY)).toEqual(['unpaid']);
    expect(textReminderReasons(facts({ balanceDue: 2000 }), TODAY)).toEqual(['owes']);
    expect(textReminderReasons(facts({ status: 'Complete', dueDate: '2026-11-20', balanceDue: 2000 }), TODAY)).toEqual(['owes']);
  });

  it('flags an order due in the next 2 days, and one whose date passed while still open', () => {
    expect(textReminderReasons(facts({ status: 'Paid', dueDate: TODAY }), TODAY)).toEqual(['soon']);
    expect(textReminderReasons(facts({ status: 'Paid', dueDate: '2026-12-03' }), TODAY)).toEqual(['soon']);
    expect(textReminderReasons(facts({ status: 'Paid', dueDate: '2026-12-04' }), TODAY)).toEqual([]);
    expect(textReminderReasons(facts({ dueDate: '2026-11-30', balanceDue: 1000 }), TODAY)).toEqual(['owes']);
    expect(textReminderReasons(facts({ status: 'Paid', dueDate: '2026-11-30' }), TODAY)).toEqual(['past']);
    expect(textReminderReasons(facts({ status: 'Complete', dueDate: '2026-11-30' }), TODAY)).toEqual([]);
  });

  it('flags unpaid Requests but never canceled orders', () => {
    expect(textReminderReasons(facts({ status: 'Request', dueDate: TODAY, balanceDue: 5000 }), TODAY)).toEqual(['unpaid']);
    expect(textReminderReasons(facts({ status: 'Canceled', dueDate: TODAY, balanceDue: 5000 }), TODAY)).toEqual([]);
  });
});
