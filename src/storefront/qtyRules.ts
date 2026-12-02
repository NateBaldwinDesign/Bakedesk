/** A good's quantity range, kept apart from the cart so the storefront's labels can use it without loading Zod. */
import type { PublicGood } from '../logic/storefrontContracts';

export interface QtyRules {
  min: number;
  step: number;
  /** Null when there is no top. Below `min` means none can be added. */
  max: number | null;
}

/** The quantity stepper's range: the good's minimum, maximum and step, capped by the stock left. */
export function qtyRules(good: Pick<PublicGood, 'minQty' | 'maxQty' | 'qtyStep' | 'stockLeft'>): QtyRules {
  const step = good.qtyStep ?? 1;
  const min = good.minQty && good.minQty > 0 ? good.minQty : step;
  const caps = [good.maxQty, good.stockLeft].filter((cap): cap is number => cap !== null);
  if (caps.length === 0) return { min, step, max: null };
  const cap = Math.min(...caps);
  return { min, step, max: cap < min ? cap : min + Math.floor((cap - min) / step) * step };
}
