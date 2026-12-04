/**
 * Auto allergens (ALLERGEN-01): finds the nine major US allergens in a recipe's ingredient names and keeps a good's
 * Allergens text up to date without repeating or losing what the baker typed. Shared by the app and the shop script.
 */

export const ALLERGENS = ['wheat', 'milk', 'eggs', 'peanuts', 'treeNuts', 'soy', 'sesame', 'fish', 'shellfish'] as const;
export type Allergen = (typeof ALLERGENS)[number];

/** Each allergen found, with the named kinds (only tree nuts have them), in the order first found. */
export type DetectedAllergens = Map<Allergen, string[]>;

interface Rule {
  label: string;
  /** Words the baker might type for this allergen in the Allergens field. */
  aliases: string[];
  /** A line with "X-free" (or "X free") for one of these skips this allergen. */
  freeWords: string[];
  /** Phrases taken out of a line before looking, like "peanut butter" for milk. */
  excludes: RegExp[];
  /** What to look for, with the name to show for it (tree nuts only). */
  words: [RegExp, string?][];
}

const word = (pattern: string) => new RegExp(`\\b(?:${pattern})\\b`);
const NUT_BUTTERS = 'peanut|almond|cashew|hazelnut|pecan|walnut|pistachio|macadamia|nut|seed|sunflower|apple|cocoa|cacao|shea|soy|soya|oat|rice|coconut|plant[- ]based';

const RULES: Record<Allergen, Rule> = {
  wheat: {
    label: 'Wheat',
    aliases: ['wheat', 'gluten'],
    freeWords: ['gluten', 'wheat'],
    excludes: [
      word('(?:rice|almond|coconut|oat|tapioca|corn|potato|chickpea|cassava|sorghum|millet|quinoa|teff|arrowroot|nut|hazelnut|pecan|peanut|soy|banana|flax|acorn)\\s+(?:flour|meal)s?'),
    ],
    words: [[word('wheat|flours?|semolina|spelt|durum|farina|graham|bread ?crumbs?|panko|couscous|bulgur')]],
  },
  milk: {
    label: 'Milk',
    aliases: ['milk', 'dairy'],
    freeWords: ['dairy', 'milk', 'lactose'],
    excludes: [word(`(?:${NUT_BUTTERS})\\s+(?:butter|milk|cream)s?`), word('cream of tartar')],
    words: [
      [
        word(
          'milks?|butter|buttermilk|buttercream|cream|creams|cheeses?|yogh?urts?|mascarpone|ricotta|ghee|whey|casein|lactose|half[- ]and[- ]half|kefir|cr[eè]me fra[iî]che',
        ),
      ],
    ],
  },
  eggs: {
    label: 'Eggs',
    aliases: ['egg', 'eggs'],
    freeWords: ['egg'],
    excludes: [word('flax eggs?')],
    words: [[word('eggs?|egg yolks?|egg whites?|yolks?|meringue|mayonnaise|mayo')]],
  },
  peanuts: {
    label: 'Peanuts',
    aliases: ['peanut', 'peanuts'],
    freeWords: ['peanut'],
    excludes: [],
    words: [[word('peanuts?|groundnuts?')]],
  },
  treeNuts: {
    label: 'Tree nuts',
    aliases: ['tree nut', 'tree nuts', 'nut', 'nuts'],
    freeWords: ['nut', 'tree nut'],
    excludes: [],
    words: [
      [word('almonds?|marzipan|frangipane'), 'almonds'],
      [word('walnuts?'), 'walnuts'],
      [word('pecans?'), 'pecans'],
      [word('cashews?'), 'cashews'],
      [word('pistachios?'), 'pistachios'],
      [word('hazelnuts?|filberts?|nutella'), 'hazelnuts'],
      [word('macadamias?(?: nuts?)?'), 'macadamia nuts'],
      [word('brazil nuts?'), 'brazil nuts'],
      [word('pine nuts?'), 'pine nuts'],
      [word('chestnuts?'), 'chestnuts'],
      [word('nuts?')],
    ],
  },
  soy: {
    label: 'Soy',
    aliases: ['soy', 'soya', 'soybeans'],
    freeWords: ['soy'],
    excludes: [],
    words: [[word('soy|soya|soybeans?|tofu|edamame|miso|tamari')]],
  },
  sesame: {
    label: 'Sesame',
    aliases: ['sesame', 'sesame seeds'],
    freeWords: ['sesame'],
    excludes: [],
    words: [[word('sesame|tahini|benne')]],
  },
  fish: {
    label: 'Fish',
    aliases: ['fish'],
    freeWords: ['fish'],
    excludes: [],
    words: [[word('fish|anchovy|anchovies|salmon|tuna|cod|tilapia|worcestershire')]],
  },
  shellfish: {
    label: 'Shellfish',
    aliases: ['shellfish', 'crustaceans'],
    freeWords: ['shellfish'],
    excludes: [],
    words: [[word('shrimps?|prawns?|crabs?|lobsters?|crawfish|crayfish')]],
  },
};

/** Vegan ingredients are free of these. */
const VEGAN_FREE: Allergen[] = ['milk', 'eggs'];

const isFree = (line: string, allergen: Allergen) =>
  RULES[allergen].freeWords.some((free) => word(`${free}s?[- ]free`).test(line)) ||
  (VEGAN_FREE.includes(allergen) && word('vegan').test(line));

function addFound(found: DetectedAllergens, allergen: Allergen, detail?: string) {
  const details = found.get(allergen) ?? [];
  if (detail !== undefined && !details.includes(detail)) details.push(detail);
  found.set(allergen, details);
}

/** The allergens in these ingredient names, in the standard order. */
export function detectAllergens(ingredients: readonly string[]): DetectedAllergens {
  const found: DetectedAllergens = new Map();
  for (const allergen of ALLERGENS) {
    const rule = RULES[allergen];
    for (const name of ingredients) {
      const raw = name.toLowerCase();
      if (isFree(raw, allergen)) continue;
      const line = rule.excludes.reduce((text, exclude) => text.replace(new RegExp(exclude, 'g'), ' '), raw);
      for (const [pattern, detail] of rule.words) {
        if (pattern.test(line)) addFound(found, allergen, detail);
      }
    }
  }
  return found;
}

interface Entry {
  allergen: Allergen | null;
  details: string[];
  text: string;
}

const NONE = /^(?:none|n\/a|no allergens)$/i;
const NUT_NAMES = new Map(RULES.treeNuts.words.flatMap(([pattern, detail]) => (detail ? [[detail, pattern] as const] : [])));

/** Splits the Allergens text on commas, semicolons and new lines, but not inside brackets. */
function splitEntries(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of text) {
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && /[,;\n]/.test(char)) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part !== '');
}

function readEntry(text: string): Entry {
  const match = /^([^(]*?)\s*(?:\(([^)]*)\))?$/.exec(text);
  const base = (match?.[1] ?? text).trim().toLowerCase();
  const details = (match?.[2] ?? '').split(',').map((part) => part.trim().toLowerCase()).filter((part) => part !== '');
  const allergen = ALLERGENS.find((candidate) => RULES[candidate].aliases.includes(base));
  if (allergen) return { allergen, details, text };
  const nut = [...NUT_NAMES].find(([, pattern]) => pattern.test(base) && base.replace(pattern, '').trim() === '');
  if (nut) return { allergen: 'treeNuts', details: [nut[0], ...details], text };
  return { allergen: null, details: [], text };
}

function entryText(entry: Entry): string {
  if (entry.allergen === null) return entry.text;
  const label = RULES[entry.allergen].label;
  return entry.details.length > 0 ? `${label} (${entry.details.join(', ')})` : label;
}

function joinEntries(entries: Entry[]): string {
  const known = entries.filter((entry) => !NONE.test(entry.text.trim()) || entry.allergen !== null);
  const kept = known.length > 0 ? known : entries.slice(0, 1);
  return kept.map(entryText).join(', ');
}

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];

/** The found allergens as Allergens text, like "Wheat, Milk, Tree nuts (pecans)". */
export const formatDetected = (found: DetectedAllergens) =>
  [...found].map(([allergen, details]) => entryText({ allergen, details, text: '' })).join(', ');

/**
 * The baker's Allergens text after a recipe change from `before` to `after` (ingredient names). Adds what the recipe
 * now has, takes out what came only from removed ingredients, and keeps everything else the baker typed, without repeats.
 */
export function mergeAllergens(current: string, before: readonly string[], after: readonly string[]): string {
  const was = detectAllergens(before);
  const now = detectAllergens(after);
  const out: Entry[] = [];
  const seenText = new Set<string>();
  for (const entry of splitEntries(current).map(readEntry)) {
    const { allergen } = entry;
    if (allergen === null) {
      const key = entry.text.toLowerCase();
      if (!seenText.has(key)) out.push(entry);
      seenText.add(key);
      continue;
    }
    const earlier = out.find((other) => other.allergen === allergen);
    const typed = entry.details.filter((detail) => !(was.get(allergen) ?? []).includes(detail));
    if (earlier) earlier.details = union(earlier.details, typed);
    else if (now.has(allergen)) out.push({ ...entry, details: typed });
    else if (!was.has(allergen)) out.push(entry);
  }
  for (const [allergen, details] of now) {
    const entry = out.find((other) => other.allergen === allergen);
    if (entry) entry.details = union(entry.details, details);
    else out.push({ allergen, details, text: '' });
  }
  return joinEntries(out);
}

/** Several Allergens texts as one, without repeats: a box's goods plus anything typed on the box. */
export function combineAllergens(texts: readonly string[]): string {
  const out: Entry[] = [];
  const seenText = new Set<string>();
  for (const entry of texts.flatMap(splitEntries).map(readEntry)) {
    if (entry.allergen === null) {
      const key = entry.text.toLowerCase();
      if (!seenText.has(key)) out.push(entry);
      seenText.add(key);
      continue;
    }
    const earlier = out.find((other) => other.allergen === entry.allergen);
    if (earlier) earlier.details = union(earlier.details, entry.details);
    else out.push({ ...entry });
  }
  return joinEntries(out);
}
