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

/** Match any selected category and any selected tag, together with every search word. */
export interface MenuFilter {
  categoryIds: readonly string[];
  tagIds: readonly string[];
  query?: string;
}

/** Lower case without accents, so “creme” finds “Crème”. */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Ingredient lists are deliberately excluded: searching for eggs should find goods, not baking ingredients. */
function matchesQuery(good: PublicGood, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const text = plain([good.name, good.description].join(' '));
  return words.every((word) => text.includes(word));
}

const searchWords = (query = '') => plain(query).split(/\s+/).filter(Boolean);

function matchingGoods(section: MenuSection, filter: MenuFilter, words: readonly string[]): PublicGood[] {
  return section.goods.filter((good) =>
    (filter.tagIds.length === 0 || filter.tagIds.some((tagId) => good.tagIds.includes(tagId))) && matchesQuery(good, words),
  );
}

/** The sections and goods that match the filter. Sections left with no goods are hidden. */
export function filterMenu(sections: readonly MenuSection[], filter: MenuFilter): MenuSection[] {
  const words = searchWords(filter.query);
  return sections
    .filter((section) => filter.categoryIds.length === 0 || filter.categoryIds.includes(section.categoryId))
    .map((section) => ({ ...section, goods: matchingGoods(section, filter, words) }))
    .filter((section) => section.goods.length > 0);
}

export interface GoodsFilterOptions {
  categories: { value: string; label: string }[];
  tags: { value: string; label: string }[];
}

/** Use the unfiltered section so choices stay stable while customers search or select filters. */
export function goodsFilterOptions(sections: readonly MenuSection[], tags: StorefrontData['tags']): GoodsFilterOptions {
  const usedTags = new Set(sections.flatMap((section) => section.goods.flatMap((good) => good.tagIds)));
  return {
    categories: sections.map((section) => ({ value: section.categoryId, label: section.categoryId === '' && section.name === 'Menu' ? 'Other goods' : section.name })),
    tags: tags.filter((tag) => usedTags.has(tag.tagId)).map((tag) => ({ value: tag.tagId, label: tag.name })),
  };
}

export function validGoodsFilter(filter: MenuFilter, options: GoodsFilterOptions): MenuFilter {
  return {
    categoryIds: filter.categoryIds.filter((id) => options.categories.some((option) => option.value === id)),
    tagIds: filter.tagIds.filter((id) => options.tags.some((option) => option.value === id)),
    query: filter.query ?? '',
  };
}
