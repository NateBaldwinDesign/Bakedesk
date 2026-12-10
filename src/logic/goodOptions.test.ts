import { describe, expect, it } from 'vitest';
import { goodOptionsSchema, goodOptionsCellSchema, optionProblem, optionVariant, optionItemName, savedOptionItemName } from './goodOptions';

describe('good options (GOOD-OPTIONS-01)', () => {
  it('uses the same parenthetical names for chosen and saved options without changing historical labels', () => {
    expect(optionItemName('Focaccia', 'Oregano')).toBe('Focaccia (Oregano)');
    expect(savedOptionItemName('Focaccia', 'Option: Oregano')).toBe(optionItemName('Focaccia', 'Oregano'));
    expect(savedOptionItemName('Focaccia', 'Option: Sage (garden) & <b>')).toBe('Focaccia (Sage (garden) & <b>)');
    expect(savedOptionItemName('Cake', 'Flavor: Chocolate Chip')).toBe('Cake (Flavor: Chocolate Chip)');
    expect(savedOptionItemName('Option: Bread', '')).toBe('Option: Bread');
    expect(optionItemName('Bread')).toBe('Bread');
  });

  it('trims labels and refuses blank, duplicate and oversized lists', () => {
    expect(goodOptionsSchema.parse([' Round ', 'Square'])).toEqual(['Round', 'Square']);
    for (const value of [[''], ['Round', ' round '], ['x'.repeat(81)], Array.from({ length: 21 }, (_, i) => String(i))]) {
      expect(goodOptionsSchema.safeParse(value).success).toBe(false);
    }
  });

  it('keeps dormant legacy groups inactive and validates the new cell format', () => {
    expect(goodOptionsCellSchema.parse('')).toBeUndefined();
    expect(goodOptionsCellSchema.parse('[{"name":"Size","choices":[{"label":"Large","priceChange":500}]}]')).toBeUndefined();
    expect(goodOptionsCellSchema.parse('{"choices":["Round","Square"]}')).toEqual(['Round', 'Square']);
    expect(goodOptionsCellSchema.safeParse('{"choices":["Round","round"]}').success).toBe(false);
    expect(goodOptionsCellSchema.safeParse('not json').success).toBe(false);
  });

  it('requires an offered choice only for goods with options and never drops stale choices', () => {
    const good = { name: 'Focaccia', options: ['Round', 'Square'] };
    expect(optionProblem(good, undefined)).toContain('Choose an option');
    expect(optionProblem(good, 'Old')).toContain('no longer offered');
    expect(optionProblem(good, 'Square')).toBeNull();
    expect(optionProblem({ name: 'Bread' }, undefined)).toBeNull();
    expect(optionProblem({ name: 'Bread' }, 'Old')).toContain('no longer offered');
    expect(optionVariant('Square')).toBe('Option: Square');
  });
});
