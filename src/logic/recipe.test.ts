import { describe, expect, it } from 'vitest';
import { decimalCell } from './sheetCells';
import { formatQty, recipeDocHtml, recipeDocUrl, scaleQty } from './recipe';

describe('decimalCell', () => {
  it('reads amounts a baker might type', () => {
    expect(decimalCell.parse('2.5')).toBe(2.5);
    expect(decimalCell.parse(' 1,000 ')).toBe(1000);
    expect(decimalCell.parse('.5')).toBe(0.5);
    expect(decimalCell.parse('')).toBeNull();
    expect(decimalCell.safeParse('a pinch').success).toBe(false);
  });
});

describe('scaling a recipe', () => {
  it('multiplies and rounds to two decimals', () => {
    expect(scaleQty(250, 2)).toBe(500);
    expect(scaleQty(3, 0.5)).toBe(1.5);
    expect(scaleQty(1, 1 / 3)).toBe(0.33);
    expect(scaleQty(null, 2)).toBeNull();
  });

  it('writes amounts without extra zeros', () => {
    expect(formatQty(1.5)).toBe('1.5');
    expect(formatQty(2)).toBe('2');
    expect(formatQty(1250)).toBe('1,250');
    expect(formatQty(null)).toBe('');
  });
});

describe('the recipe Doc', () => {
  it('has the four headings and the ingredients as a snapshot table', () => {
    const html = recipeDocHtml({
      name: 'Sourdough',
      yieldQty: 2,
      yieldUnit: 'loaves',
      ingredients: [{ ingredient: 'Flour', qty: 1000, unit: 'g', note: 'bread flour' }],
    });
    for (const heading of ['Yield', 'Ingredients', 'Method', 'Notes']) expect(html).toContain(`<h2>${heading}</h2>`);
    expect(html).toContain('<title>Recipe: Sourdough</title>');
    expect(html).toContain('2 loaves');
    expect(html).toContain('<td>Flour</td><td>1,000</td><td>g</td><td>bread flour</td>');
    expect(html).toMatch(/snapshot/i);
  });

  it('escapes what the baker typed', () => {
    const html = recipeDocHtml({ name: '<b>Tart</b>', yieldQty: null, yieldUnit: '', ingredients: [{ ingredient: 'A & B', qty: null, unit: '', note: '"x"' }] });
    expect(html).toContain('Recipe: &lt;b&gt;Tart&lt;/b&gt;');
    expect(html).toContain('A &amp; B');
    expect(html).toContain('&quot;x&quot;');
    expect(html).not.toContain('<b>');
  });

  it('leaves the Ingredients section ready to fill when there are none', () => {
    expect(recipeDocHtml({ name: 'Tart', yieldQty: null, yieldUnit: '', ingredients: [] })).not.toContain('<table');
  });

  it('links to the Doc in Google Docs', () => {
    expect(recipeDocUrl('abc')).toBe('https://docs.google.com/document/d/abc/edit');
  });
});
