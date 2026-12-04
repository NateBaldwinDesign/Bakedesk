/** Short labels on a good's card (plan Section 10.1). */
import { formatCents } from '../components/formatMoney';
import { LOW_STOCK, type PublicGood, type StorefrontData } from '../logic/storefrontContracts';
import { goodIconKind, type GoodIconKind } from '../logic/goodIcon';
import type { GoodAction } from './goodAction';
import { qtyRules } from './qtyRules';

type StockFields = Pick<PublicGood, 'stockLeft' | 'minQty' | 'maxQty' | 'qtyStep'>;

/** True when none are left, or fewer than the smallest order allowed, so nobody can order it. */
export function soldOut(good: StockFields): boolean {
  const rules = qtyRules(good);
  return good.stockLeft === 0 || (rules.max !== null && rules.max < rules.min);
}

/** "$18.00 / dozen", "Starting at $30.00", or "Ask the baker". */
export function priceLabel(good: Pick<PublicGood, 'priceType' | 'price' | 'unitLabel'>): string {
  if (good.priceType === 'none' || good.price === null) return 'Ask the baker';
  const unit = good.unitLabel.trim() ? ` / ${good.unitLabel.trim()}` : '';
  const amount = `${formatCents(good.price)}${unit}`;
  return good.priceType === 'variable' ? `Starting at ${amount}` : amount;
}

/** "Sold out", "Only 3 left", or null when there is plenty or stock isn't counted. */
export function stockLabel(good: StockFields): string | null {
  if (soldOut(good)) return 'Sold out';
  if (good.stockLeft === null) return null;
  return good.stockLeft <= LOW_STOCK ? `Only ${good.stockLeft} left` : null;
}

/** The one note on a good's card and panel, and its tone: why it can't be ordered, Coming soon, or how few are left (BK-03, BOX-02). */
export function goodNote(good: PublicGood, action: GoodAction): { label: string; tone: 'error' | 'warning' | 'info' } | null {
  if (action === 'sold_out') return { label: 'Sold out', tone: 'error' };
  if (good.comingSoon) return { label: 'Coming soon', tone: 'info' };
  if (action === 'message') return { label: 'Message for availability', tone: 'info' };
  const stock = stockLabel(good);
  return stock ? { label: stock, tone: soldOut(good) ? 'error' : 'warning' } : null;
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
export function amountLabel(good: StockFields & Pick<PublicGood, 'dailyStock'>): string | null {
  if (soldOut(good)) return 'Sold out';
  if (good.stockLeft !== null) return `${good.stockLeft} left`;
  return good.dailyStock !== null ? `Up to ${good.dailyStock} a day` : null;
}

/** The icon shown when a good has no photo, from its category's name, its own name, or whether it's a box (PHOTO-ICON-01). */
export function iconKindOf(good: Pick<PublicGood, 'categoryId' | 'name' | 'boxContents'>, categories: StorefrontData['categories']): GoodIconKind {
  const category = categories.find((each) => each.categoryId === good.categoryId);
  return goodIconKind(category?.name ?? '', good.name, good.boxContents.length > 0);
}
