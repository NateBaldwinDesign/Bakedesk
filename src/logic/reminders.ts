/**
 * Customer reminders (plan Section 10.4, P6-T02): which reminders an order needs today. The shop script uses it to
 * email them each morning, and to mark orders with no email as "Needs reminder" so the baker can text instead.
 */
import { addDays } from './availability';
import { OPEN_STATUSES, type OrderStatus } from './model';

export const REMINDER_KINDS = ['balance', 'pickup'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export interface ReminderFacts {
  status: OrderStatus;
  dueDate: string | null;
  balanceDue: number | null;
  invoiceSent: boolean;
  /** ISO time of the last balance reminder, or blank. */
  balanceRemindedAt: string;
  /** ISO time of the pickup reminder, or blank. */
  pickupRemindedAt: string;
}

export interface ReminderSwitches {
  balance: boolean;
  pickup: boolean;
}

/** Owner's choice: balance reminders start 2 days before the order date (D-067). */
export const BALANCE_REMINDER_DAYS = 2;
/** "At most once per 48 hours", less a little so the daily job a few seconds early still counts. */
const BALANCE_REMINDER_GAP_MS = 46 * 60 * 60 * 1000;
const REMINDED_STATUSES: readonly OrderStatus[] = ['Pending Deposit', 'Confirmed', 'Paid'];

export function remindersDue(order: ReminderFacts, today: string, now: Date, switches: ReminderSwitches): ReminderKind[] {
  const due = order.dueDate;
  if (due === null || due < today || !REMINDED_STATUSES.includes(order.status)) return [];
  const kinds: ReminderKind[] = [];
  const lastBalance = Date.parse(order.balanceRemindedAt);
  if (
    switches.balance &&
    order.invoiceSent &&
    (order.balanceDue ?? 0) > 0 &&
    due <= addDays(today, BALANCE_REMINDER_DAYS) &&
    (Number.isNaN(lastBalance) || now.getTime() - lastBalance >= BALANCE_REMINDER_GAP_MS)
  ) {
    kinds.push('balance');
  }
  if (switches.pickup && due === addDays(today, 1) && order.pickupRemindedAt === '') kinds.push('pickup');
  return kinds;
}

/**
 * Why the baker might text a customer a reminder by hand (OR-02): the deposit isn't paid, money is still owed, the
 * order is due within 2 days, or its date passed while it's still open. Shown on the order page; nothing is saved.
 */
export const TEXT_REMINDER_REASONS = ['unpaid', 'owes', 'soon', 'past'] as const;
export type TextReminderReason = (typeof TEXT_REMINDER_REASONS)[number];

export interface TextReminderFacts {
  status: OrderStatus;
  dueDate: string | null;
  balanceDue: number | null;
}

export const TEXT_REMINDER_SOON_DAYS = 2;

export function textReminderReasons(order: TextReminderFacts, today: string): TextReminderReason[] {
  if (order.status === 'Request' || order.status === 'Canceled') return [];
  const open = OPEN_STATUSES.includes(order.status);
  const due = order.dueDate;
  const reasons: TextReminderReason[] = [];
  if (order.status === 'Pending Deposit') reasons.push('unpaid');
  else if ((order.balanceDue ?? 0) > 0) reasons.push('owes');
  if (open && due !== null && due >= today && due <= addDays(today, TEXT_REMINDER_SOON_DAYS)) reasons.push('soon');
  if (open && due !== null && due < today) reasons.push('past');
  return reasons;
}
