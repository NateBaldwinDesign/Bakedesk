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
