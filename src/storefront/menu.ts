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

/** One category (undefined for all; blank for goods with no category), together with every search word. */
export interface MenuFilter {
  categoryId?: string;
  query?: string;
}

/** Lower case without accents, so “creme” finds “Crème”. */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Searches the name, description and tag names. Ingredient lists are deliberately excluded: searching for eggs
 * should find goods, not baking ingredients.
 */
function matchesQuery(good: PublicGood, words: readonly string[], tagNames: ReadonlyMap<string, string>): boolean {
  if (words.length === 0) return true;
  const tags = good.tagIds.flatMap((tagId) => tagNames.get(tagId) ?? []);
  const text = plain([good.name, good.description, ...tags].join(' '));
  return words.every((word) => text.includes(word));
}

const searchWords = (query = '') => plain(query).split(/\s+/).filter(Boolean);

/** The sections and goods that match the filter. Sections left with no goods are hidden. */
export function filterMenu(sections: readonly MenuSection[], filter: MenuFilter, tags: StorefrontData['tags'] = []): MenuSection[] {
  const words = searchWords(filter.query);
  const tagNames = new Map(tags.map((tag) => [tag.tagId, tag.name]));
  return sections
    .filter((section) => filter.categoryId === undefined || section.categoryId === filter.categoryId)
    .map((section) => ({ ...section, goods: section.goods.filter((good) => matchesQuery(good, words, tagNames)) }))
    .filter((section) => section.goods.length > 0);
}

export interface GoodsFilterOptions {
  categories: { value: string; label: string }[];
}

/** Use the unfiltered sections so choices stay stable while customers search or pick a category. */
export function goodsFilterOptions(sections: readonly MenuSection[]): GoodsFilterOptions {
  return {
    categories: sections.map((section) => ({ value: section.categoryId, label: section.categoryId === '' && section.name === 'Menu' ? 'Other goods' : section.name })),
  };
}

/** Drops a category that this section doesn't have, such as one from an old link. */
export function validGoodsFilter(filter: MenuFilter, options: GoodsFilterOptions): MenuFilter {
  const known = options.categories.some((option) => option.value === filter.categoryId);
  return { ...(known ? { categoryId: filter.categoryId } : {}), query: filter.query ?? '' };
}
