/** Bulk edit for goods (GOODS-BULK-01): one set of changes merged into each selected good. Shared with the shop script. */
import { MAX_GOOD_TAGS, type GoodRecord, type GoodsBulkChanges } from './goodsContracts';

export type BulkResult = { ok: true; good: GoodRecord } | { ok: false; reason: string };

const unique = <T>(items: readonly T[]) => [...new Set(items)];

function mergeTags(current: readonly string[], tags: NonNullable<GoodsBulkChanges['tags']>): string[] {
  switch (tags.mode) {
    case 'replace':
      return unique(tags.tagIds);
    case 'addRemove':
      return unique([...current, ...tags.add]).filter((id) => !tags.remove.includes(id));
  }
}

function offerOn(when: NonNullable<GoodsBulkChanges['offerOn']>): Pick<GoodRecord, 'availableDates' | 'availableWeekdays'> {
  switch (when.when) {
    case 'any':
      return { availableDates: [], availableWeekdays: [] };
    case 'weekdays':
      return { availableDates: [], availableWeekdays: unique(when.weekdays).sort((a, b) => a - b) };
    case 'dates':
      return { availableDates: unique(when.dates).sort(), availableWeekdays: [] };
  }
}

/** Why a good in a drop that isn't over can't have its status, For sale or Offer it on changed (BOX-03, D-142). */
export const dropHoldReason = (dropName: string) =>
  `This good is in the drop “${dropName}”, which sets its status, For sale and Offer it on. Change them from the drop, or wait until it is over.`;

/**
 * The good with the changes applied, or the reason it can't take them. Parts left out of `changes` stay as they are.
 * `heldBy` names the drop the good is in, if any; that drop sets its status, For sale and Offer it on.
 */
export function applyBulkChanges(good: GoodRecord, changes: GoodsBulkChanges, heldBy: string | null = null): BulkResult {
  if (heldBy !== null && (changes.status !== undefined || changes.sellable !== undefined || changes.offerOn !== undefined)) {
    return { ok: false, reason: dropHoldReason(heldBy) };
  }
  const next: GoodRecord = { ...good };
  if (changes.tags) next.tagIds = mergeTags(good.tagIds, changes.tags);
  if (changes.categoryId !== undefined) next.categoryId = changes.categoryId;
  if (changes.sellable !== undefined) next.sellable = changes.sellable;
  if (changes.featured !== undefined) next.featured = changes.featured;
  if (changes.status !== undefined) next.status = changes.status;
  if (changes.minQty !== undefined) next.minQty = changes.minQty;
  if (changes.maxQty !== undefined) next.maxQty = changes.maxQty;
  if (changes.qtyStep !== undefined) next.qtyStep = changes.qtyStep;
  if (changes.stock) {
    next.stockMode = changes.stock.stockMode;
    next.stock = changes.stock.stockMode === 'none' ? null : changes.stock.stock;
  }
  if (changes.offerOn) Object.assign(next, offerOn(changes.offerOn));
  if (changes.price) {
    next.priceType = changes.price.priceType;
    next.price = changes.price.priceType === 'fixed' ? changes.price.price : null;
    if (changes.price.unitLabel !== undefined) next.unitLabel = changes.price.unitLabel;
  }
  if (changes.allergens !== undefined) next.allergens = changes.allergens;
  if (changes.allowInspirationPhotos !== undefined) next.allowInspirationPhotos = changes.allowInspirationPhotos;
  if (changes.showIngredients !== undefined) next.showIngredients = changes.showIngredients;

  if (next.tagIds.length > MAX_GOOD_TAGS) return { ok: false, reason: `It would have more than ${MAX_GOOD_TAGS} tags.` };
  if (next.minQty !== null && next.maxQty !== null && next.minQty > next.maxQty) {
    return { ok: false, reason: `Its smallest order (${next.minQty}) would be more than its largest order (${next.maxQty}).` };
  }
  return { ok: true, good: next };
}
