/**
 * Add-ons (ADDON-01): extras like a Gift box that a good or box offers. An add-on is never sold on its own. On an
 * order, each chosen add-on is its own line right after its good's line, with `addOnFor` set to that line's number,
 * and the same quantity as the good.
 */

interface AddOnCandidate {
  goodId: string;
  kind: string;
  status: string;
}

/** The add-ons customers can choose on a good: Active add-ons in the good's order. Hidden ones stay attached but aren't offered. */
export function offeredAddOns<G extends AddOnCandidate>(good: { addOnIds: readonly string[] }, goods: readonly G[]): G[] {
  const byId = new Map(goods.map((item) => [item.goodId, item]));
  return good.addOnIds.flatMap((id) => {
    const addOn = byId.get(id);
    return addOn && addOn.kind === 'addon' && addOn.status === 'Active' ? [addOn] : [];
  });
}

/** True for a line added to another line's good. */
export const isAddOnLine = (line: { addOnFor?: number | null }): boolean => typeof line.addOnFor === 'number' && line.addOnFor > 0;

export interface LineGroup<L> {
  line: L;
  addOns: L[];
}

/**
 * Each good's line with its add-on lines, in order, for receipts, invoices and order screens. Lines are numbered
 * from 1 unless they carry `lineNo`. An add-on whose good isn't there shows as its own line.
 */
export function groupOrderLines<L extends { addOnFor?: number | null; lineNo?: number }>(lines: readonly L[]): LineGroup<L>[] {
  const groups: LineGroup<L>[] = [];
  const byLineNo = new Map<number, LineGroup<L>>();
  lines.forEach((line, index) => {
    const parent = isAddOnLine(line) ? byLineNo.get(line.addOnFor ?? 0) : undefined;
    if (parent) {
      parent.addOns.push(line);
      return;
    }
    const group: LineGroup<L> = { line, addOns: [] };
    groups.push(group);
    byLineNo.set(line.lineNo ?? index + 1, group);
  });
  return groups;
}

/**
 * The `addon_for` value for each line about to be written, numbered from 1: `addOnOf` is the index of the good's
 * line in the same list, or null for a good's own line.
 */
export function addOnLineNumbers(lines: readonly { addOnOf: number | null }[]): (number | null)[] {
  return lines.map((line) => (line.addOnOf === null ? null : line.addOnOf + 1));
}
