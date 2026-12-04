/** The kinds of picture shown in place of a missing photo (PHOTO-ICON-01, D-143). */
export type GoodIconKind = 'box' | 'cookie' | 'cake' | 'pie' | 'bread' | 'candy' | 'pizza' | 'bakery';

/** Words checked in order: the first kind with a match wins, so "shortbread" is a cookie, not bread. */
const KEYWORDS: readonly (readonly [GoodIconKind, RegExp])[] = [
  ['cookie', /cookie|biscuit|biscotti|shortbread|gingerbread|snickerdoodle|macaron|brownie|blondie/],
  ['cake', /cake|torte|cupcake/],
  ['pie', /\bpies?\b|tart|galette|quiche|cobbler/],
  ['bread', /bread|loaf|loaves|sourdough|baguette|bagel|brioche|focaccia|challah|toast|\bbuns?\b|\brolls?\b|ciabatta/],
  ['candy', /candy|candies|fudge|toffee|caramel|truffle|chocolates/],
  ['pizza', /pizza|flatbread/],
];

function matchKind(text: string): GoodIconKind | undefined {
  const lower = text.toLowerCase();
  return KEYWORDS.find(([, pattern]) => pattern.test(lower))?.[0];
}

/**
 * Which icon stands in for a good's missing photo. Boxes get a box; otherwise the baker's category name decides,
 * then the good's own name, then a general bakery icon.
 */
export function goodIconKind(categoryName: string, goodName: string, isBox = false): GoodIconKind {
  if (isBox) return 'box';
  return matchKind(categoryName) ?? matchKind(goodName) ?? 'bakery';
}
