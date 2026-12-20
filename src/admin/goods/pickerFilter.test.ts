import { describe, expect, it } from 'vitest';
import { addLabel, filterPickerGoods, isFiltering, NO_PICKER_FILTER, type PickerGood } from './pickerFilter';

const good = (overrides: Partial<PickerGood> = {}): PickerGood => ({
  goodId: 'g1',
  name: 'Sourdough Loaf',
  detail: '$12.00',
  categoryId: 'bread',
  tagIds: ['vegan'],
  searchText: 'Crusty. Wheat',
  imageUrl: '',
  isBox: false,
  added: false,
  ...overrides,
});

const goods = [
  good(),
  good({ goodId: 'g2', name: 'Lemon Tart', categoryId: 'pastry', tagIds: ['vegan', 'gf'], searchText: 'Milk, eggs' }),
  good({ goodId: 'g3', name: 'Rye Bread', categoryId: 'bread', tagIds: [], searchText: '' }),
];
const ids = (list: PickerGood[]) => list.map((g) => g.goodId);

describe('filterPickerGoods', () => {
  it('keeps every good when nothing is picked', () => {
    expect(ids(filterPickerGoods(goods, NO_PICKER_FILTER))).toEqual(['g1', 'g2', 'g3']);
  });

  it('matches every search word in the name or extra words, ignoring case', () => {
    expect(ids(filterPickerGoods(goods, { ...NO_PICKER_FILTER, search: 'BREAD' }))).toEqual(['g3']);
    expect(ids(filterPickerGoods(goods, { ...NO_PICKER_FILTER, search: 'milk lemon' }))).toEqual(['g2']);
    expect(ids(filterPickerGoods(goods, { ...NO_PICKER_FILTER, search: 'milk rye' }))).toEqual([]);
  });

  it('narrows by category and needs every picked tag', () => {
    expect(ids(filterPickerGoods(goods, { ...NO_PICKER_FILTER, categoryId: 'bread' }))).toEqual(['g1', 'g3']);
    expect(ids(filterPickerGoods(goods, { ...NO_PICKER_FILTER, tagIds: ['vegan'] }))).toEqual(['g1', 'g2']);
    expect(ids(filterPickerGoods(goods, { ...NO_PICKER_FILTER, tagIds: ['vegan', 'gf'] }))).toEqual(['g2']);
    expect(ids(filterPickerGoods(goods, { search: 'sour', categoryId: 'bread', tagIds: ['vegan'] }))).toEqual(['g1']);
  });
});

describe('picker words', () => {
  it('says whether a filter is on and how many goods will be added', () => {
    expect(isFiltering(NO_PICKER_FILTER)).toBe(false);
    expect(isFiltering({ ...NO_PICKER_FILTER, search: '  ' })).toBe(false);
    expect(isFiltering({ ...NO_PICKER_FILTER, tagIds: ['gf'] })).toBe(true);
    expect(addLabel(0)).toBe('Add goods');
    expect(addLabel(1)).toBe('Add 1 good');
    expect(addLabel(3)).toBe('Add 3 goods');
  });
});
