/** The Farmstand page's form (FS-02): Settings rows in, Settings rows out. */
import {
  canFarmstand,
  closeTimeOf,
  FARMSTAND_QTY_MAX,
  parseFarmstandItems,
  type FarmstandStatus,
} from '../../logic/farmstand';
import type { GoodRecord } from '../../logic/goodsContracts';

export interface FarmstandRow {
  goodId: string;
  status: FarmstandStatus;
  /** Blank shows no count. */
  qty: string;
}

export interface FarmstandFormValues {
  showOnStorefront: boolean;
  closeTime: string;
  location: string;
  items: FarmstandRow[];
}

/** The saved form, leaving out goods that can't be on the farmstand anymore (archived, no set price, deleted). */
export function farmstandFormValues(settings: Record<string, string>, goods: readonly GoodRecord[]): FarmstandFormValues {
  const usable = new Set(goods.filter(canFarmstand).map((good) => good.goodId));
  return {
    showOnStorefront: (settings.section_farmstand_on ?? '').trim().toUpperCase() !== 'FALSE',
    closeTime: closeTimeOf(settings.farmstand_close_time),
    location: settings.farmstand_location ?? '',
    items: parseFarmstandItems(settings.farmstand_goods_json)
      .filter((item) => usable.has(item.goodId))
      .map((item) => ({ goodId: item.goodId, status: item.status, qty: item.qty === null ? '' : String(item.qty) })),
  };
}

const countOf = (qty: string): number | null => (qty.trim() === '' ? null : Number(qty.trim()));

const goodCount = (qty: string) => {
  const count = countOf(qty);
  return count === null || (Number.isInteger(count) && count >= 0 && count <= FARMSTAND_QTY_MAX);
};

/** The first thing to fix before saving, or null. */
export function farmstandFormProblem(values: FarmstandFormValues, names: ReadonlyMap<string, string>): string | null {
  const bad = values.items.find((item) => !goodCount(item.qty));
  return bad
    ? `How many ${names.get(bad.goodId) ?? 'of this good'}: use a whole number from 0 to ${FARMSTAND_QTY_MAX}, or leave it blank.`
    : null;
}

/** The Settings rows to save. */
export function farmstandSettings(values: FarmstandFormValues): Record<string, string> {
  return {
    section_farmstand_on: values.showOnStorefront ? 'TRUE' : 'FALSE',
    farmstand_close_time: values.closeTime,
    farmstand_location: values.location.trim(),
    farmstand_goods_json: JSON.stringify(
      values.items.map((item) => ({ goodId: item.goodId, status: item.status, qty: countOf(item.qty) })),
    ),
  };
}

/** The list with one row moved up (-1) or down (+1); unchanged at either end. */
export function moveRow<T>(rows: readonly T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  const next = [...rows];
  if (to < 0 || to >= rows.length) return next;
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}
