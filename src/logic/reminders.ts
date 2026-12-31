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
  paymentDueDate?: string | null;
  paymentRemindedAt?: string;
}

export interface ReminderSwitches {
  balance: boolean;
  pickup: boolean;
}

export function remindersDue(order: ReminderFacts, today: string, _now: Date, switches: ReminderSwitches): ReminderKind[] {
  const due = order.dueDate;
  if (due === null || due < today || order.status === 'Complete' || order.status === 'Canceled') return [];
  const kinds: ReminderKind[] = [];
  const deadline = order.paymentDueDate;
  if (
    switches.balance &&
    order.invoiceSent &&
    (order.balanceDue ?? 0) > 0 &&
    deadline &&
    today >= addDays(deadline, -1) &&
    today <= deadline &&
    !order.paymentRemindedAt
  ) {
    kinds.push('balance');
  }
  if (switches.pickup && order.status === 'Paid' && order.balanceDue !== null && order.balanceDue <= 0 && due === addDays(today, 1) && order.pickupRemindedAt === '') kinds.push('pickup');
  return kinds;
}

/**
 * True when a drop order gets the "ready for pickup" email this morning (DROP-PICKUP-01): it's due today, verified
 * fully paid, and hasn't had the email yet. It follows the pickup reminder switch.
 */
export function pickupReadyDue(
  order: { status: OrderStatus; dueDate: string | null; balanceDue: number | null; dropId: string; readySentAt: string },
  today: string,
  switches: Pick<ReminderSwitches, 'pickup'>,
): boolean {
  return (
    switches.pickup && order.dropId !== '' && order.status === 'Paid' && order.balanceDue !== null && order.balanceDue <= 0 &&
    order.dueDate === today && order.readySentAt === ''
  );
}

/** How long after pickup a thank-you may still go out, so turning it on never emails old orders. */
export const THANK_YOU_DAYS = 3;

/** Whether a completed order gets its thank-you email today, once (DELIVERY-01). */
export function thankYouDue(order: { status: OrderStatus; dueDate: string | null; sentAt: string }, today: string, on: boolean): boolean {
  return (
    on && order.status === 'Complete' && order.sentAt === '' && order.dueDate !== null &&
    order.dueDate <= today && order.dueDate >= addDays(today, -THANK_YOU_DAYS)
  );
}

/**
 * Why the baker might text a customer a reminder by hand (OR-02): payment isn't verified, money is still owed, the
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
  if (order.status === 'Canceled') return [];
  const open = OPEN_STATUSES.includes(order.status);
  const due = order.dueDate;
  const reasons: TextReminderReason[] = [];
  if (order.status === 'Pending Deposit' || order.status === 'Request') reasons.push('unpaid');
  else if ((order.balanceDue ?? 0) > 0) reasons.push('owes');
  if (open && due !== null && due >= today && due <= addDays(today, TEXT_REMINDER_SOON_DAYS)) reasons.push('soon');
  if (open && due !== null && due < today) reasons.push('past');
  return reasons;
}
