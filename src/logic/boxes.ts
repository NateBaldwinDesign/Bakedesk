/** Boxes: a good made of other goods at set quantities (BOX-01). Shared by the app and the shop script. */
import { combineAllergens } from './allergens';

interface Line {
  boxId: string;
  lineNo: number;
  goodId: string;
  qty: number;
}

/** One box's lines, in the baker's order. */
export const boxContentsOf = <T extends Line>(boxId: string, lines: readonly T[]): T[] =>
  lines.filter((line) => line.boxId === boxId).sort((a, b) => a.lineNo - b.lineNo);

/** The ingredient names of every good in the box, each name once (whatever its case or spacing). Never amounts. */
export function boxIngredientNames(
  boxId: string,
  lines: readonly Line[],
  ingredients: readonly { goodId: string; ingredient: string }[],
): string[] {
  const names = new Map<string, string>();
  for (const line of boxContentsOf(boxId, lines)) {
    for (const item of ingredients) {
      const name = item.ingredient.trim().replace(/\s+/g, ' ');
      const key = name.toLowerCase();
      if (item.goodId === line.goodId && name !== '' && !names.has(key)) names.set(key, name);
    }
  }
  return [...names.values()];
}

/** The allergens of every good in the box plus anything typed on the box itself, each once. */
export function boxAllergens(
  box: { goodId: string; allergens: string },
  lines: readonly Line[],
  goods: readonly { goodId: string; allergens: string }[],
): string {
  const inside = boxContentsOf(box.goodId, lines).map((line) => goods.find((good) => good.goodId === line.goodId)?.allergens ?? '');
  return combineAllergens([box.allergens, ...inside]);
}

/** The goods inside `boxIds` that aren't in `selling`, in box order, each once: shown to look at, never ordered (BOX-02). */
export function boxFlavorIds(boxIds: readonly string[], selling: ReadonlySet<string>, lines: readonly Line[]): string[] {
  const ids = boxIds.flatMap((boxId) => boxContentsOf(boxId, lines).map((line) => line.goodId));
  return [...new Set(ids)].filter((goodId) => !selling.has(goodId));
}

/** True when a good is offered only on set dates and none of them has come yet, so it shows as Coming soon (BOX-02). */
export const startsLater = (good: { availableDates: readonly string[] }, today: string): boolean =>
  good.availableDates.length > 0 && good.availableDates.every((date) => date > today);
