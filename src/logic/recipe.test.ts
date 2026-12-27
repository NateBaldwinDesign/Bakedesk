import { describe, expect, it } from 'vitest';
import { decimalCell } from './sheetCells';
import { formatQty, methodText, parseMethod, parseNotes, recipeDocHtml, recipeDocUrl, recipeFromDocHtml, recipePrintUrl, scaleQty } from './recipe';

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
    expect(html).toMatch(/printable copy/i);
    expect(html).toContain('No method yet');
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

describe('the method and notes text (FB-11)', () => {
  it('reads one step per line, with ## lines as section headings', () => {
    expect(parseMethod('Mix the flour\n\n## Bake\n  Heat the oven  \nBake 40 minutes')).toEqual([
      { heading: '', steps: ['Mix the flour'] },
      { heading: 'Bake', steps: ['Heat the oven', 'Bake 40 minutes'] },
    ]);
    expect(parseMethod('  \n')).toEqual([]);
  });

  it('writes sections back to the same text', () => {
    const sections = [{ heading: '', steps: ['Mix'] }, { heading: 'Bake', steps: ['Heat', 'Bake'] }];
    expect(methodText(sections)).toBe('Mix\n\n## Bake\nHeat\nBake');
    expect(parseMethod(methodText(sections))).toEqual(sections);
  });

  it('reads notes one per line, skipping blank ones', () => {
    expect(parseNotes('Freeze well\n\n  Keeps 3 days ')).toEqual(['Freeze well', 'Keeps 3 days']);
  });

  it('puts the method and notes in the Doc, escaped', () => {
    const html = recipeDocHtml({
      name: 'Tart', yieldQty: null, yieldUnit: '', ingredients: [],
      content: { method: [{ heading: '', steps: ['Mix <well>'] }, { heading: 'Bake', steps: ['Bake'] }], notes: ['A & B'] },
    });
    expect(html).toContain('<h2>Method</h2><ol><li>Mix &lt;well&gt;</li></ol><h3>Bake</h3><ol><li>Bake</li></ol>');
    expect(html).toContain('<h2>Notes</h2><p>A &amp; B</p>');
    expect(html).not.toContain('<h3></h3>');
  });

  it('links to a PDF of the Doc for printing', () => {
    expect(recipePrintUrl('abc')).toBe('https://docs.google.com/document/d/abc/export?format=pdf');
  });
});

describe('copying a Doc into BakeDesk (FB-11)', () => {
  it('reads the method and notes from a Doc BakeDesk made', () => {
    const html = recipeDocHtml({
      name: 'Tart', yieldQty: 1, yieldUnit: 'tart', ingredients: [{ ingredient: 'Flour', qty: 100, unit: 'g', note: '' }],
      content: { method: [{ heading: 'Crust', steps: ['Mix', 'Chill'] }, { heading: 'Bake', steps: ['Bake 30 minutes'] }], notes: ['Keeps 2 days'] },
    });
    expect(recipeFromDocHtml(html)).toEqual({ method: '## Crust\nMix\nChill\n\n## Bake\nBake 30 minutes', notes: 'Keeps 2 days', found: true });
  });

  it('reads a hand-written Doc the way Google exports it', () => {
    const html = '<html><head><style>.c1{color:#000}</style></head><body><p class="title"><span>Grinch Cookies</span></p>'
      + '<h2><span>Ingredients</span></h2><p><span>1 cup butter</span></p>'
      + '<p><span class="c1">Instructions:</span></p><ol><li><span>Cream the butter &amp; sugar</span></li><li><span>Bake at 350&deg;F</span></li></ol>'
      + '<h3><span>Rolling</span></h3><ul><li><span>Roll in sugar</span></li></ul>'
      + '<h2><span>Notes</span></h2><p><span>Freezes&nbsp;well</span></p><p></p></body></html>';
    expect(recipeFromDocHtml(html)).toEqual({
      method: 'Cream the butter & sugar\nBake at 350\u00b0F\n\n## Rolling\nRoll in sugar',
      notes: 'Freezes well',
      found: true,
    });
  });

  it('leaves the ingredients out, from a table or a list, wherever the Doc puts them', () => {
    const html = '<body><p class="title"><span>Scones</span></p>'
      + '<p><span>Ingredients for 12 scones</span></p><table><tr><td><p>Flour</p></td><td><p>2 cups</p></td></tr></table>'
      + '<h2><span>Ingredients for the glaze</span></h2><ul><li>1 cup sugar</li><li>Lemon zest</li></ul>'
      + '<p><b>Directions:</b> Preheat to 400&deg;F</p><ol><li>Cut in butter</li></ol>'
      + '<p>Serves well warm</p><p>Tips</p><p>Freeze unbaked</p></body>';
    expect(recipeFromDocHtml(html)).toEqual({
      method: 'Preheat to 400\u00b0F\nCut in butter\nServes well warm',
      notes: 'Freeze unbaked',
      found: true,
    });
  });

  it('with no Method label, takes the numbered list as the method and skips lines that start with an amount', () => {
    const html = '<body><h1>Tart</h1><ul><li>1 cup flour</li><li>\u00bd tsp salt</li></ul>'
      + '<ol><li>Mix it all</li><li>Bake</li></ol><p>Best the same day</p></body>';
    expect(recipeFromDocHtml(html)).toEqual({ method: 'Mix it all\nBake', notes: 'Best the same day', found: false });
  });
});
