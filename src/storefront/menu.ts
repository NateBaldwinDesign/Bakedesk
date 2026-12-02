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

/** What the customer chose to see (BK-08): one category (null for all) and tags a good must all have. */
export interface MenuFilter {
  categoryId: string | null;
  tagIds: readonly string[];
}

/** The sections and goods that match the filter. Sections left with no goods are hidden. */
export function filterMenu(sections: readonly MenuSection[], filter: MenuFilter): MenuSection[] {
  return sections
    .filter((section) => filter.categoryId === null || section.categoryId === filter.categoryId)
    .map((section) => ({ ...section, goods: section.goods.filter((good) => filter.tagIds.every((tagId) => good.tagIds.includes(tagId))) }))
    .filter((section) => section.goods.length > 0);
}
