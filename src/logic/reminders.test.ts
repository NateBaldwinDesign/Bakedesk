import { describe, expect, it } from 'vitest';
import { remindersDue, textReminderReasons, type ReminderFacts, type TextReminderFacts } from './reminders';

const TODAY = '2026-12-01';
const NOW = new Date('2026-12-01T15:00:00Z');
const ON = { balance: true, pickup: true };

const order = (facts: Partial<ReminderFacts> = {}): ReminderFacts => ({
  status: 'Confirmed',
  dueDate: '2026-12-03',
  balanceDue: 2000,
  invoiceSent: true,
  balanceRemindedAt: '',
  pickupRemindedAt: '',
  ...facts,
});

describe('remindersDue', () => {
  it('reminds about a balance when the order is 2 days away or less', () => {
    expect(remindersDue(order(), TODAY, NOW, ON)).toEqual(['balance']);
    expect(remindersDue(order({ dueDate: TODAY }), TODAY, NOW, ON)).toEqual(['balance']);
    expect(remindersDue(order({ dueDate: '2026-12-04' }), TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue(order({ dueDate: '2026-11-30' }), TODAY, NOW, ON)).toEqual([]);
  });

  it('skips the balance reminder when nothing is owed or the invoice was never sent', () => {
    expect(remindersDue(order({ balanceDue: 0 }), TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue(order({ balanceDue: null }), TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue(order({ invoiceSent: false }), TODAY, NOW, ON)).toEqual([]);
  });

  it('sends a balance reminder at most about every 48 hours', () => {
    expect(remindersDue(order({ balanceRemindedAt: '2026-11-30T15:00:00Z' }), TODAY, NOW, ON)).toEqual([]);
    // The daily job runs a few seconds apart each morning, so two days later still counts.
    expect(remindersDue(order({ balanceRemindedAt: '2026-11-29T15:00:09Z' }), TODAY, NOW, ON)).toEqual(['balance']);
  });

  it('reminds about pickup the day before, once', () => {
    const tomorrow = order({ dueDate: '2026-12-02', balanceDue: 0 });
    expect(remindersDue(tomorrow, TODAY, NOW, ON)).toEqual(['pickup']);
    expect(remindersDue({ ...tomorrow, pickupRemindedAt: '2026-12-01T15:00:00Z' }, TODAY, NOW, ON)).toEqual([]);
    expect(remindersDue(order({ dueDate: '2026-12-02' }), TODAY, NOW, ON)).toEqual(['balance', 'pickup']);
  });

  it('skips requests, canceled and complete orders', () => {
    for (const status of ['Request', 'Canceled', 'Complete'] as const) {
      expect(remindersDue(order({ status, dueDate: '2026-12-02' }), TODAY, NOW, ON)).toEqual([]);
    }
    expect(remindersDue(order({ status: 'Paid', dueDate: '2026-12-02', balanceDue: 0 }), TODAY, NOW, ON)).toEqual(['pickup']);
    expect(remindersDue(order({ status: 'Pending Deposit' }), TODAY, NOW, ON)).toEqual(['balance']);
  });

  it('follows the owner’s switches and skips orders with no date', () => {
    const both = order({ dueDate: '2026-12-02' });
    expect(remindersDue(both, TODAY, NOW, { balance: false, pickup: true })).toEqual(['pickup']);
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
    expect(textReminderReasons(facts({ dueDate: '2026-11-30', balanceDue: 1000 }), TODAY)).toEqual(['owes', 'past']);
    expect(textReminderReasons(facts({ status: 'Complete', dueDate: '2026-11-30' }), TODAY)).toEqual([]);
  });

  it('never flags requests or canceled orders', () => {
    expect(textReminderReasons(facts({ status: 'Request', dueDate: TODAY, balanceDue: 5000 }), TODAY)).toEqual([]);
    expect(textReminderReasons(facts({ status: 'Canceled', dueDate: TODAY, balanceDue: 5000 }), TODAY)).toEqual([]);
  });
});
