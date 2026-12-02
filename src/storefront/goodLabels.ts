/** Short labels on a good's card (plan Section 10.1). */
import { formatCents } from '../components/formatMoney';
import { LOW_STOCK, type PublicGood } from '../logic/storefrontContracts';

/** "$18.00 / dozen", "Starting at $30.00", or "Ask the baker". */
export function priceLabel(good: Pick<PublicGood, 'priceType' | 'price' | 'unitLabel'>): string {
  if (good.priceType === 'none' || good.price === null) return 'Ask the baker';
  const unit = good.unitLabel.trim() ? ` / ${good.unitLabel.trim()}` : '';
  const amount = `${formatCents(good.price)}${unit}`;
  return good.priceType === 'variable' ? `Starting at ${amount}` : amount;
}

/** "Sold out", "Only 3 left", or null when there is plenty or stock isn't counted. */
export function stockLabel(good: Pick<PublicGood, 'stockLeft'>): string | null {
  if (good.stockLeft === null) return null;
  if (good.stockLeft === 0) return 'Sold out';
  return good.stockLeft <= LOW_STOCK ? `Only ${good.stockLeft} left` : null;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "A, B and C". */
export function listText(items: readonly string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * When a good can be had (BK-08): its dates still to come, or "Every Friday", or null when any open day works.
 * Dates are YYYY-MM-DD, so they sort as text; `formatDate` writes each one for customers.
 */
export function offeredLabel(
  good: Pick<PublicGood, 'availableDates' | 'availableWeekdays'>,
  today: string,
  formatDate: (date: string) => string,
): string | null {
  const weekdays = [...good.availableWeekdays].sort((a, b) => a - b);
  if (good.availableDates.length > 0) {
    const onWeekday = (date: string) => weekdays.length === 0 || weekdays.includes(new Date(`${date}T00:00:00Z`).getUTCDay());
    const coming = [...good.availableDates].filter((date) => date >= today && onWeekday(date)).sort();
    return coming.length > 0 ? listText(coming.map(formatDate)) : 'No dates coming up';
  }
  return weekdays.length > 0 ? `Every ${listText(weekdays.map((day) => WEEKDAYS[day] ?? ''))}` : null;
}

/** "12 left", "Up to 6 a day", "Sold out", or null when the baker doesn't count stock. */
export function amountLabel(good: Pick<PublicGood, 'stockLeft' | 'dailyStock'>): string | null {
  if (good.stockLeft !== null) return good.stockLeft === 0 ? 'Sold out' : `${good.stockLeft} left`;
  return good.dailyStock !== null ? `Up to ${good.dailyStock} a day` : null;
}
