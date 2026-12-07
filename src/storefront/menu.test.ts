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
    [good('rye', 'bread', ['gf']), good('loaf', 'bread', ['gf', 'vegan']), good('apple', 'pies', ['vegan']), good('fudge', '', ['gf'])],
  );
  const ids = (shown: ReturnType<typeof filterMenu>) => shown.map((section) => [section.categoryId, section.goods.map((g) => g.goodId)]);

  it('shows everything with no filters', () => {
    expect(filterMenu(sections, { categoryIds: [], tagIds: [] })).toEqual(sections);
  });

  it('shows one category, including the goods with no category', () => {
    expect(ids(filterMenu(sections, { categoryIds: ['pies'], tagIds: [] }))).toEqual([['pies', ['apple']]]);
    expect(ids(filterMenu(sections, { categoryIds: [''], tagIds: [] }))).toEqual([['', ['fudge']]]);
  });

  it('matches any chosen tag and category, but requires both groups to match', () => {
    expect(ids(filterMenu(sections, { categoryIds: [], tagIds: ['gf'] }))).toEqual([
      ['bread', ['rye', 'loaf']],
      ['', ['fudge']],
    ]);
    expect(ids(filterMenu(sections, { categoryIds: ['bread', 'pies'], tagIds: ['gf', 'vegan'] }))).toEqual([
      ['bread', ['rye', 'loaf']],
      ['pies', ['apple']],
    ]);
    expect(ids(filterMenu(sections, { categoryIds: ['pies'], tagIds: ['gf'] }))).toEqual([]);
  });
});

describe('filterMenu search (SF-R01)', () => {
  const sections = menuSections(
    [{ categoryId: 'pies', name: 'Pies', description: '' }],
    [
      { ...good('apple', 'pies', ['vegan']), name: 'Apple Pie', description: 'Flaky crust', ingredients: ['Apples', 'Cinnamon'] },
      { ...good('creme', 'pies'), name: 'Crème brûlée tart', description: '', ingredients: [] },
      { ...good('lemon', ''), name: 'Lemon bars', description: 'Bright and tangy', ingredients: ['Lemon', 'Butter'] },
    ],
  );
  const found = (query: string, categoryId: string | null = null, tagIds: string[] = []) =>
    filterMenu(sections, { categoryIds: categoryId === null ? [] : [categoryId], tagIds, query }).flatMap((section) => section.goods.map((g) => g.goodId));

  it('matches names and descriptions, ignoring case and accents, but not ingredients', () => {
    expect(found('APPLE')).toEqual(['apple']);
    expect(found('tangy')).toEqual(['lemon']);
    expect(found('butter')).toEqual([]);
    expect(found('cinnamon')).toEqual([]);
    expect(found('creme brulee')).toEqual(['creme']);
  });

  it('needs every word, in any order', () => {
    expect(found('crust pie')).toEqual(['apple']);
    expect(found('pie lemon')).toEqual([]);
  });

  it('shows everything for a blank search, and combines with the category and tags', () => {
    expect(found('   ')).toEqual(['apple', 'creme', 'lemon']);
    expect(found('a', 'pies')).toEqual(['apple', 'creme']);
    expect(found('a', null, ['vegan'])).toEqual(['apple']);
  });

  it('finds eggs when they are the good itself, but not when they are only an ingredient', () => {
    const eggSections = menuSections([], [
      { ...good('eggs', ''), name: 'Farm eggs' },
      { ...good('cookies', ''), name: 'Cookies', ingredients: ['Eggs'] },
    ]);
    expect(filterMenu(eggSections, { categoryIds: [], tagIds: [], query: 'eggs' }).flatMap((section) => section.goods.map((item) => item.goodId))).toEqual(['eggs']);
  });
});

describe('section-scoped filter options', () => {
  it('labels uncategorized goods without borrowing the Menu section name', () => {
    expect(goodsFilterOptions(menuSections([], [good('a', '')]), []).categories).toEqual([{ value: '', label: 'Other goods' }]);
  });

  it('keeps only categories and tags used by this section, including sold-out and coming-soon goods', () => {
    const categories = [
      { categoryId: 'c1', name: 'Cookies', description: '' },
      { categoryId: 'empty', name: 'Empty', description: '' },
    ];
    const tags = [{ tagId: 'unused', name: 'Sampler sets' }, { tagId: 'used', name: 'Vegan' }];
    const goods = [
      { ...good('a', 'c1', ['used']), stockLeft: 0 },
      { ...good('b', 'gone', ['unknown']), comingSoon: true },
    ];
    const options = goodsFilterOptions(menuSections(categories, goods), tags);
    expect(options).toEqual({
      categories: [{ value: 'c1', label: 'Cookies' }, { value: '', label: 'More' }],
      tags: [{ value: 'used', label: 'Vegan' }],
    });
    expect(validGoodsFilter({ categoryIds: ['empty', 'c1'], tagIds: ['unused', 'used'], query: 'apple' }, options)).toEqual({
      categoryIds: ['c1'], tagIds: ['used'], query: 'apple',
    });
  });
});
