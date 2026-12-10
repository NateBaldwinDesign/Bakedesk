import { describe, expect, it } from 'vitest';
import { ingredientKey, ingredientLibrary, STARTER_INGREDIENTS, suggestIngredients } from './ingredientNames';

const row = (goodId: string, ingredient: string) => ({ goodId, ingredient });

describe('ingredientKey', () => {
  it('ignores capitals and extra spaces', () => {
    expect(ingredientKey('  All-purpose   FLOUR ')).toBe('all-purpose flour');
  });
});

describe('STARTER_INGREDIENTS', () => {
  it('has no repeats', () => {
    const keys = STARTER_INGREDIENTS.map(ingredientKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('ingredientLibrary', () => {
  it('counts the goods using each name and keeps the most used spelling', () => {
    const library = ingredientLibrary(
      [row('g1', 'butter'), row('g2', 'Butter'), row('g3', 'Butter'), row('g3', 'Butter '), row('g1', 'AP flour')],
      ['Butter', 'Salt'],
    );
    expect(library).toEqual([
      { name: 'AP flour', uses: 1 },
      { name: 'Butter', uses: 3 },
      { name: 'Salt', uses: 0 },
    ]);
  });

  it('skips blank names', () => {
    expect(ingredientLibrary([row('g1', '  ')], [])).toEqual([]);
  });
});

describe('suggestIngredients', () => {
  const library = ingredientLibrary(
    [row('g1', 'Bread flour'), row('g2', 'Bread flour'), row('g1', 'Cornflour')],
    ['All-purpose flour', 'Flour', 'Flaky sea salt', 'Bread flour'],
  );

  it('shows nothing under 3 letters', () => {
    expect(suggestIngredients(library, 'fl')).toEqual([]);
    expect(suggestIngredients(library, ' f l ')).toEqual([]);
  });

  it('puts names starting with the text first, then a word starting with it, then any match', () => {
    expect(suggestIngredients(library, 'FLO')).toEqual(['Flour', 'Bread flour', 'All-purpose flour', 'Cornflour']);
  });

  it('puts names the shop uses before starter names in the same group', () => {
    const shop = ingredientLibrary([row('g1', 'Flour blend')], ['Flour']);
    expect(suggestIngredients(shop, 'flour')).toEqual(['Flour blend', 'Flour']);
  });

  it('shows at most the limit', () => {
    const many = ingredientLibrary([], Array.from({ length: 20 }, (_, index) => `Sugar ${index}`));
    expect(suggestIngredients(many, 'sug')).toHaveLength(8);
    expect(suggestIngredients(many, 'sug', { limit: 3 })).toHaveLength(3);
  });

  it('can leave names out', () => {
    expect(suggestIngredients(library, 'bread', { exclude: ['bread FLOUR'] })).toEqual([]);
  });
});
