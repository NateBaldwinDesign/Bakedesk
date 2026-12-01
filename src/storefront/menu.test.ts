import { describe, expect, it } from 'vitest';
import type { PublicGood } from '../logic/storefrontContracts';
import { menuSections } from './menu';

const good = (goodId: string, categoryId: string) => ({ goodId, categoryId }) as PublicGood;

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
