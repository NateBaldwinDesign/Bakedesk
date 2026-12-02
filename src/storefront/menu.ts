/** Groups the menu by category for the storefront (plan Section 10.1). */
import type { PublicGood, StorefrontData } from '../logic/storefrontContracts';

export interface MenuSection {
  /** Blank for goods with no category, or one that's turned off. */
  categoryId: string;
  name: string;
  description: string;
  goods: PublicGood[];
}

/** Categories in the baker's order, each with its goods in the baker's order. Empty categories are left out. */
export function menuSections(categories: StorefrontData['categories'], goods: readonly PublicGood[]): MenuSection[] {
  const known = new Set(categories.map((category) => category.categoryId));
  const sections: MenuSection[] = categories.map((category) => ({
    ...category,
    goods: goods.filter((good) => good.categoryId === category.categoryId),
  }));
  const other = goods.filter((good) => !known.has(good.categoryId));
  if (other.length > 0) sections.push({ categoryId: '', name: categories.length > 0 ? 'More' : 'Menu', description: '', goods: other });
  return sections.filter((section) => section.goods.length > 0);
}

/** What the customer chose to see (BK-08): one category (null for all), tags a good must all have, and search words (SF-R01). */
export interface MenuFilter {
  categoryId: string | null;
  tagIds: readonly string[];
  query?: string;
}

/** Lower case without accents, so “creme” finds “Crème”. */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** A good matches when every search word is in its name, description or ingredients. */
function matchesQuery(good: PublicGood, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const text = plain([good.name, good.description, ...good.ingredients].join(' '));
  return words.every((word) => text.includes(word));
}

const searchWords = (query = '') => plain(query).split(/\s+/).filter(Boolean);

function matchingGoods(section: MenuSection, filter: MenuFilter, words: readonly string[]): PublicGood[] {
  return section.goods.filter((good) => filter.tagIds.every((tagId) => good.tagIds.includes(tagId)) && matchesQuery(good, words));
}

/** The sections and goods that match the filter. Sections left with no goods are hidden. */
export function filterMenu(sections: readonly MenuSection[], filter: MenuFilter): MenuSection[] {
  const words = searchWords(filter.query);
  return sections
    .filter((section) => filter.categoryId === null || section.categoryId === filter.categoryId)
    .map((section) => ({ ...section, goods: matchingGoods(section, filter, words) }))
    .filter((section) => section.goods.length > 0);
}

/** How many goods in each category match the tags and search, whichever category is picked (for the category chips). */
export function countMatches(sections: readonly MenuSection[], filter: MenuFilter): Map<string, number> {
  const words = searchWords(filter.query);
  return new Map(sections.map((section) => [section.categoryId, matchingGoods(section, filter, words).length]));
}
