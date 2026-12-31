/**
 * A drop's pickup time or time range (DROP-PICKUP-01), and how it reads in emails and on customer pages. Times are
 * 24-hour HH:MM text, blank when the baker didn't set one. Only `from` means one set time.
 */
export interface PickupTimes {
  pickupFrom?: string | undefined;
  pickupUntil?: string | undefined;
}

/** "2:30 PM" from a 24-hour HH:MM time. */
export function clockTime(time: string): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

/** "2:00 PM", "2:00 PM to 4:00 PM", or blank when no time is set. */
export function pickupTimeText({ pickupFrom = '', pickupUntil = '' }: PickupTimes): string {
  if (pickupFrom === '') return '';
  return pickupUntil === '' ? clockTime(pickupFrom) : `${clockTime(pickupFrom)} to ${clockTime(pickupUntil)}`;
}

/** The time as the end of a sentence: " at 2:00 PM", " between 2:00 PM and 4:00 PM", or blank. */
export function pickupTimePhrase({ pickupFrom = '', pickupUntil = '' }: PickupTimes): string {
  if (pickupFrom === '') return '';
  return pickupUntil === '' ? ` at ${clockTime(pickupFrom)}` : ` between ${clockTime(pickupFrom)} and ${clockTime(pickupUntil)}`;
}

/** Why the times don't work, or null. */
export function pickupTimesProblem({ pickupFrom = '', pickupUntil = '' }: PickupTimes): string | null {
  if (pickupUntil === '') return null;
  if (pickupFrom === '') return 'Add a “Pickup from” time, or clear “Pickup until”.';
  return pickupUntil > pickupFrom ? null : '“Pickup until” has to be later than “Pickup from”.';
}

/**
 * The time one order is picked up. The order's own time wins. The drop's times count only for a pickup order still on
 * the drop's pickup day, so an order the baker moved never shows the wrong time. A delivery uses the drop's delivery
 * times the same way (DELIVERY-01).
 */
export function orderPickupTimes(
  order: { dueDate: string | null; dueTime: string | null; delivery: boolean },
  drop: (PickupTimes & { pickupDate: string; deliveryFrom?: string | undefined; deliveryUntil?: string | undefined }) | null | undefined,
): PickupTimes {
  if (order.dueTime) return { pickupFrom: order.dueTime };
  if (!drop || order.dueDate !== drop.pickupDate) return {};
  if (order.delivery) return { pickupFrom: drop.deliveryFrom, pickupUntil: drop.deliveryUntil };
  return { pickupFrom: drop.pickupFrom, pickupUntil: drop.pickupUntil };
}
