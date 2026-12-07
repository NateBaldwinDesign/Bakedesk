import { describe, expect, it } from 'vitest';
import type { PublicGood } from '../logic/storefrontContracts';
import { filterMenu, goodsFilterOptions, menuSections, validGoodsFilter } from './menu';

const good = (goodId: string, categoryId: string, tagIds: string[] = []) =>
  ({ goodId, categoryId, tagIds, name: goodId, description: '', ingredients: [] }) as unknown as PublicGood;

describe('menuSections', () => {
  it('keeps category order, hides empty ones, and gathers the rest under More', () => {
    const sections = menuSections(
      [
        { categoryId: 'c1', name: 'Cookies', description: '' },
        { categoryId: 'c2', name: 'Pies', description: '' },
        { categoryId: 'c3', name: 'Empty', description: '' },
      ],
      [good('a', 'c2'), good('b', ''), good('c', 'c1'), good('d', 'gone'), good('e', 'c2')],
    );
    expect(sections.map((section) => [section.name, section.goods.map((g) => g.goodId)])).toEqual([
      ['Cookies', ['c']],
      ['Pies', ['a', 'e']],
      ['More', ['b', 'd']],
    ]);
  });

  it('calls it Menu when there are no categories', () => {
    expect(menuSections([], [good('a', '')]).map((section) => section.name)).toEqual(['Menu']);
  });
});

describe('filterMenu (BK-08)', () => {
  const sections = menuSections(
    [
      { categoryId: 'bread', name: 'Sourdough bread', description: '' },
      { categoryId: 'pies', name: 'Pies', description: '' },
    ],
    [good('rye', 'bread'), good('loaf', 'bread'), good('apple', 'pies'), good('fudge', '')],
  );
  const ids = (shown: ReturnType<typeof filterMenu>) => shown.map((section) => [section.categoryId, section.goods.map((g) => g.goodId)]);

  it('shows everything with no category', () => {
    expect(filterMenu(sections, {})).toEqual(sections);
  });

  it('shows one category, including the goods with no category', () => {
    expect(ids(filterMenu(sections, { categoryId: 'pies' }))).toEqual([['pies', ['apple']]]);
    expect(ids(filterMenu(sections, { categoryId: '' }))).toEqual([['', ['fudge']]]);
  });
});

describe('filterMenu search (SF-R01, SF-FILTER-02)', () => {
  const sections = menuSections(
    [{ categoryId: 'pies', name: 'Pies', description: '' }],
    [
      { ...good('apple', 'pies', ['vegan']), name: 'Apple Pie', description: 'Flaky crust', ingredients: ['Apples', 'Cinnamon'] },
      { ...good('creme', 'pies'), name: 'Crème brûlée tart', description: '', ingredients: [] },
      { ...good('lemon', '', ['gf']), name: 'Lemon bars', description: 'Bright and tangy', ingredients: ['Lemon', 'Butter'] },
    ],
  );
  const tags = [{ tagId: 'vegan', name: 'Vegan' }, { tagId: 'gf', name: 'Gluten free' }];
  const found = (query: string, categoryId?: string) =>
    filterMenu(sections, { categoryId, query }, tags).flatMap((section) => section.goods.map((g) => g.goodId));

  it('matches names and descriptions, ignoring case and accents, but not ingredients', () => {
    expect(found('APPLE')).toEqual(['apple']);
    expect(found('tangy')).toEqual(['lemon']);
    expect(found('butter')).toEqual([]);
    expect(found('cinnamon')).toEqual([]);
    expect(found('creme brulee')).toEqual(['creme']);
  });

  it('matches tag names, alone or with other words', () => {
    expect(found('vegan')).toEqual(['apple']);
    expect(found('gluten free')).toEqual(['lemon']);
    expect(found('gluten lemon')).toEqual(['lemon']);
    expect(found('vegan lemon')).toEqual([]);
    expect(filterMenu(sections, { query: 'vegan' }).flatMap((section) => section.goods)).toEqual([]);
  });

  it('needs every word, in any order', () => {
    expect(found('crust pie')).toEqual(['apple']);
    expect(found('pie lemon')).toEqual([]);
  });

  it('shows everything for a blank search, and combines with the category', () => {
    expect(found('   ')).toEqual(['apple', 'creme', 'lemon']);
    expect(found('a', 'pies')).toEqual(['apple', 'creme']);
  });

  it('finds eggs when they are the good itself, but not when they are only an ingredient', () => {
    const eggSections = menuSections([], [
      { ...good('eggs', ''), name: 'Farm eggs' },
      { ...good('cookies', ''), name: 'Cookies', ingredients: ['Eggs'] },
    ]);
    expect(filterMenu(eggSections, { query: 'eggs' }).flatMap((section) => section.goods.map((item) => item.goodId))).toEqual(['eggs']);
  });
});

describe('section-scoped filter options', () => {
  it('labels uncategorized goods without borrowing the Menu section name', () => {
    expect(goodsFilterOptions(menuSections([], [good('a', '')])).categories).toEqual([{ value: '', label: 'Other goods' }]);
  });

  it('keeps only categories used by this section, and drops an unknown category', () => {
    const categories = [
      { categoryId: 'c1', name: 'Cookies', description: '' },
      { categoryId: 'empty', name: 'Empty', description: '' },
    ];
    const goods = [{ ...good('a', 'c1'), stockLeft: 0 }, { ...good('b', 'gone'), comingSoon: true }];
    const options = goodsFilterOptions(menuSections(categories, goods));
    expect(options).toEqual({ categories: [{ value: 'c1', label: 'Cookies' }, { value: '', label: 'More' }] });
    expect(validGoodsFilter({ categoryId: 'c1', query: 'apple' }, options)).toEqual({ categoryId: 'c1', query: 'apple' });
    expect(validGoodsFilter({ categoryId: 'empty', query: 'apple' }, options)).toEqual({ query: 'apple' });
  });
});
