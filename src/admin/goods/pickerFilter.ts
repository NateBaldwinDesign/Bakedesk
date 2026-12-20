/** The goods picker's list rows and filter (GOODS-PICKER-01). Pure, so screens with different good shapes share it. */
import type { GoodRecord } from '../../logic/goodsContracts';
import { priceText } from './goodForm';

/** One good as the picker lists it. */
export interface PickerGood {
  goodId: string;
  name: string;
  /** A short second line, usually the price. */
  detail: string;
  categoryId: string;
  tagIds: readonly string[];
  /** Extra words the search also looks in, like the description and allergens. */
  searchText: string;
  imageUrl: string;
  isBox: boolean;
  /** Already on the farmstand, drop, order or box: shown but can't be picked. */
  added: boolean;
}

export interface PickerFilter {
  search: string;
  /** Blank means every category. */
  categoryId: string;
  /** A good must have every one of these. */
  tagIds: readonly string[];
}

export const NO_PICKER_FILTER: PickerFilter = { search: '', categoryId: '', tagIds: [] };

/** Goods matching every search word (name or `searchText`), the category and all the picked tags, in list order. */
export function filterPickerGoods(goods: readonly PickerGood[], filter: PickerFilter): PickerGood[] {
  const words = filter.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return goods.filter((good) => {
    if (filter.categoryId !== '' && good.categoryId !== filter.categoryId) return false;
    if (!filter.tagIds.every((tagId) => good.tagIds.includes(tagId))) return false;
    const haystack = `${good.name} ${good.searchText}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** True when any filter is narrowing the list. */
export const isFiltering = (filter: PickerFilter): boolean =>
  filter.search.trim() !== '' || filter.categoryId !== '' || filter.tagIds.length > 0;

/** Picker rows for goods from the Goods tab; goods in `addedIds` show as Added. */
export function pickerGoods(goods: readonly GoodRecord[], addedIds: readonly string[], formatCents: (cents: number) => string): PickerGood[] {
  return goods.map((good) => ({
    goodId: good.goodId,
    name: good.name,
    detail: priceText(good, formatCents),
    categoryId: good.categoryId,
    tagIds: good.tagIds,
    searchText: `${good.description} ${good.allergens}`,
    imageUrl: good.imageUrl,
    isBox: good.kind === 'box',
    added: addedIds.includes(good.goodId),
  }));
}

/** The main button's words, like "Add 3 goods". */
export function addLabel(count: number): string {
  if (count === 0) return 'Add goods';
  return count === 1 ? 'Add 1 good' : `Add ${count} goods`;
}
