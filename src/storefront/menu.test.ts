import { describe, expect, it } from 'vitest';
import type { PublicGood } from '../logic/storefrontContracts';
import { filterMenu, menuSections } from './menu';

const good = (goodId: string, categoryId: string, tagIds: string[] = []) => ({ goodId, categoryId, tagIds }) as PublicGood;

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
    expect(filterMenu(sections, { categoryId: null, tagIds: [] })).toEqual(sections);
  });

  it('shows one category, including the goods with no category', () => {
    expect(ids(filterMenu(sections, { categoryId: 'pies', tagIds: [] }))).toEqual([['pies', ['apple']]]);
    expect(ids(filterMenu(sections, { categoryId: '', tagIds: [] }))).toEqual([['', ['fudge']]]);
  });

  it('needs every chosen tag, and hides sections left empty', () => {
    expect(ids(filterMenu(sections, { categoryId: null, tagIds: ['gf'] }))).toEqual([
      ['bread', ['rye', 'loaf']],
      ['', ['fudge']],
    ]);
    expect(ids(filterMenu(sections, { categoryId: null, tagIds: ['gf', 'vegan'] }))).toEqual([['bread', ['loaf']]]);
    expect(ids(filterMenu(sections, { categoryId: 'pies', tagIds: ['gf'] }))).toEqual([]);
  });
});
