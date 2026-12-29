import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { goodsDataSchema, goodsRenameIngredientDataSchema, goodsSaveDataSchema, recipePreviewDataSchema } from '../../src/logic/goodsContracts';
import { copyRecipesFromDocs, describeCopyRecipes } from './Recipes';
import { signedInShop } from './testEnv';

const errorText = (reply: ApiResponse) => (reply.ok ? '' : `${reply.error.code}: ${reply.error.message}`);
const dataOf = (reply: ApiResponse) => (reply as { data: unknown }).data;

async function shopWithGood() {
  const shop = await signedInShop();
  const reply = shop.call('goods.save', { good: { name: 'Sourdough', priceType: 'variable' } });
  const { goodId } = goodsSaveDataSchema.parse(dataOf(reply));
  const setting = (key: string) => shop.env.tabs.readRows('Settings').find((row) => row.key === key)?.value ?? '';
  const goodRow = () => shop.env.tabs.readRows('Goods').find((row) => row.good_id === goodId) ?? {};
  const ingredientRows = () => shop.env.tabs.readRows('RecipeIngredients');
  return { ...shop, goodId, setting, goodRow, ingredientRows };
}

describe('goods.saveIngredients (P3-T01 part 3)', () => {
  it('replaces only that good’s ingredients and saves the yield', async () => {
    const { env, call, goodId, goodRow, ingredientRows } = await shopWithGood();
    env.tabs.appendRows('RecipeIngredients', [{ good_id: 'other', line_no: '1', ingredient: 'Salt', qty: '5', unit: 'g', note: '' }]);
    call('goods.saveIngredients', { goodId, ingredients: [{ ingredient: 'Old', qty: 1 }] });

    const reply = call('goods.saveIngredients', {
      goodId,
      yieldQty: 2,
      yieldUnit: 'loaves',
      ingredients: [
        { ingredient: 'Flour', qty: 1000, unit: 'g', note: 'bread flour' },
        { ingredient: '=Water', qty: 0.5, unit: 'l' },
      ],
    });
    expect(errorText(reply)).toBe('');
    expect(ingredientRows().map((row) => [row.good_id, row.line_no, row.ingredient, row.qty])).toEqual([
      ['other', '1', 'Salt', '5'],
      [goodId, '1', 'Flour', '1000'],
      [goodId, '2', "'=Water", '0.5'],
    ]);
    expect(goodRow()).toMatchObject({ yield_qty: '2', yield_unit: 'loaves' });

    const data = goodsSaveDataSchema.parse(dataOf(reply));
    expect(data.goods.find((good) => good.goodId === goodId)).toMatchObject({ yieldQty: 2, yieldUnit: 'loaves' });
    expect(data.ingredients.filter((line) => line.goodId === goodId)).toEqual([
      { goodId, lineNo: 1, ingredient: 'Flour', qty: 1000, unit: 'g', note: 'bread flour' },
      // The fake Sheet keeps the apostrophe that blocks formulas; Google Sheets hides it.
      { goodId, lineNo: 2, ingredient: "'=Water", qty: 0.5, unit: 'l', note: '' },
    ]);
  });

  it('keeps the allergens up to date with the recipe, keeping what the baker typed (ALLERGEN-01)', async () => {
    const { env, call, goodId, goodRow } = await shopWithGood();
    env.tabs.updateCells('Goods', 0, { allergens: 'milk, Made near sesame' });
    call('goods.saveIngredients', { goodId, ingredients: [{ ingredient: 'Bread flour' }, { ingredient: 'Butter' }, { ingredient: 'Pecans' }] });
    expect(goodRow().allergens).toBe('Milk, Made near sesame, Wheat, Tree nuts (pecans)');

    const reply = call('goods.saveIngredients', { goodId, ingredients: [{ ingredient: 'Bread flour' }] });
    expect(goodRow().allergens).toBe('Made near sesame, Wheat');
    expect(goodsSaveDataSchema.parse(dataOf(reply)).goods[0]?.allergens).toBe('Made near sesame, Wheat');
  });

  it('lists ingredients with the goods, in line order, skipping rows it can’t read', async () => {
    const { env, call, goodId } = await shopWithGood();
    env.tabs.appendRows('RecipeIngredients', [
      { good_id: goodId, line_no: '2', ingredient: 'Water', qty: '700', unit: 'g', note: '' },
      { good_id: goodId, line_no: '1', ingredient: 'Flour', qty: 'lots', unit: 'g', note: '' },
      { good_id: goodId, line_no: '3', ingredient: 'Salt', qty: '', unit: '', note: 'a pinch' },
    ]);
    const data = goodsDataSchema.parse(dataOf(call('goods.list', {})));
    expect(data.ingredients.map((line) => line.ingredient)).toEqual(['Water', 'Salt']);
    expect(data.ingredients[1]?.qty).toBeNull();
  });

  it('refuses a good that is gone or a bad list', async () => {
    const { call, goodId } = await shopWithGood();
    expect(errorText(call('goods.saveIngredients', { goodId: 'nope', ingredients: [] }))).toMatch(/^NOT_FOUND/);
    expect(errorText(call('goods.saveIngredients', { goodId, ingredients: [{ ingredient: '' }] }))).toMatch(/^BAD_REQUEST/);
    expect(errorText(call('goods.saveIngredients', { goodId, yieldQty: -1, ingredients: [] }))).toMatch(/^BAD_REQUEST/);
  });
});

describe('prep and bake times (RECIPE-LINK-01)', () => {
  it('saves the times with the ingredients, keeps them when left out and clears them with null', async () => {
    const { call, goodId, goodRow } = await shopWithGood();
    const reply = call('goods.saveIngredients', { goodId, prepMinutes: 30, bakeMinutes: 45, ingredients: [{ ingredient: 'Flour' }] });
    expect(goodRow()).toMatchObject({ prep_minutes: '30', bake_minutes: '45' });
    expect(goodsSaveDataSchema.parse(dataOf(reply)).goods[0]).toMatchObject({ prepMinutes: 30, bakeMinutes: 45 });

    call('goods.saveIngredients', { goodId, ingredients: [{ ingredient: 'Flour' }] });
    expect(goodRow()).toMatchObject({ prep_minutes: '30', bake_minutes: '45' });

    call('goods.saveIngredients', { goodId, prepMinutes: null, bakeMinutes: 60, ingredients: [] });
    expect(goodRow()).toMatchObject({ prep_minutes: '', bake_minutes: '60' });
  });

  it('refuses times that aren’t whole minutes up to a week', async () => {
    const { call, goodId } = await shopWithGood();
    expect(errorText(call('goods.saveIngredients', { goodId, prepMinutes: 2.5, ingredients: [] }))).toBe('BAD_REQUEST: prepMinutes: Use whole minutes.');
    expect(errorText(call('goods.saveIngredients', { goodId, bakeMinutes: 99999, ingredients: [] }))).toBe('BAD_REQUEST: bakeMinutes: Keep each time under a week.');
    expect(errorText(call('goods.saveIngredients', { goodId, bakeMinutes: '30', ingredients: [] }))).toMatch(/^BAD_REQUEST/);
  });

  it('works on a Sheet set up before the times arrived, adding their columns on the first save', async () => {
    const { env, call, goodId, goodRow } = await shopWithGood();
    const old = env.sheet.get('Goods')!;
    const keep = old.headers.map((name, at) => [name, at] as const).filter(([name]) => name !== 'prep_minutes' && name !== 'bake_minutes');
    env.sheet.set('Goods', { headers: keep.map(([name]) => name), rows: old.rows.map((row) => keep.map(([, at]) => row[at] ?? '')) });
    expect(goodsDataSchema.parse(dataOf(call('goods.list'))).goods[0]).toMatchObject({ prepMinutes: null, bakeMinutes: null });
    expect(dataOf(call('system.checkUpdate'))).toMatchObject({ sheetNeedsSetup: false });

    call('goods.saveIngredients', { goodId, bakeMinutes: 40, ingredients: [] });
    expect(env.sheet.get('Goods')!.headers).toEqual(expect.arrayContaining(['prep_minutes', 'bake_minutes']));
    expect(goodRow()).toMatchObject({ bake_minutes: '40' });
  });

  it('reads a mistyped time as none', async () => {
    const { env, call } = await shopWithGood();
    env.tabs.updateCells('Goods', 0, { prep_minutes: 'about an hour', bake_minutes: '-5' });
    expect(goodsDataSchema.parse(dataOf(call('goods.list'))).goods[0]).toMatchObject({ prepMinutes: null, bakeMinutes: null });
  });
});

describe('goods.saveRecipeText (FB-11)', () => {
  it('saves the method and notes on the good, blocking formulas', async () => {
    const { call, goodId, goodRow } = await shopWithGood();
    const reply = call('goods.saveRecipeText', { goodId, method: '  ## Dough\nMix  ', notes: '-Keeps 3 days' });
    expect(errorText(reply)).toBe('');
    expect(goodRow()).toMatchObject({ recipe_method: '## Dough\nMix', recipe_notes: "'-Keeps 3 days" });
    // The apostrophe that blocks formulas never reaches the app.
    expect(goodsSaveDataSchema.parse(dataOf(reply)).goods.find((good) => good.goodId === goodId)).toMatchObject({
      recipeMethod: '## Dough\nMix',
      recipeNotes: '-Keeps 3 days',
    });
  });

  it('refuses a good that is gone or text that is too long', async () => {
    const { call, goodId } = await shopWithGood();
    expect(errorText(call('goods.saveRecipeText', { goodId: 'nope', method: 'Mix' }))).toMatch(/^NOT_FOUND/);
    expect(errorText(call('goods.saveRecipeText', { goodId, method: 'x'.repeat(20_001) }))).toMatch(/^BAD_REQUEST/);
  });
});

describe('goods.createRecipeDoc', () => {
  it('makes a private Doc in the good’s own folder from the recipe in BakeDesk and links it (D-120, FB-11)', async () => {
    const { env, call, goodId, setting, goodRow } = await shopWithGood();
    call('goods.saveIngredients', { goodId, yieldQty: 2, yieldUnit: 'loaves', ingredients: [{ ingredient: 'Flour', qty: 1000, unit: 'g' }] });
    call('goods.saveRecipeText', { goodId, method: '## Dough\nMix the flour', notes: 'Freezes well' });

    const reply = call('goods.createRecipeDoc', { goodId });
    expect(errorText(reply)).toBe('');
    const docId = goodRow().recipe_doc_id ?? '';
    const doc = env.files.get(docId);
    expect(doc).toMatchObject({ name: 'Recipe: Sourdough', parentId: goodRow().folder_id, folder: false, linkShared: false });
    expect(doc?.content).toContain('<td>Flour</td><td>1,000</td>');
    expect(doc?.content).toContain('<h3>Dough</h3><ol><li>Mix the flour</li></ol>');
    expect(doc?.content).toContain('<p>Freezes well</p>');
    expect(env.files.get(goodRow().folder_id ?? '')).toMatchObject({ name: 'Sourdough', parentId: setting('drive_goods_id') });
    expect(goodRow().recipe_url).toBe(`https://docs.google.com/document/d/${docId}/edit`);
    expect(goodsSaveDataSchema.parse(dataOf(reply)).goods.find((good) => good.goodId === goodId)?.recipeDocId).toBe(docId);
  });

  it('rewrites the same Doc next time instead of making another, and makes a new one when it was trashed', async () => {
    const { env, call, goodId, goodRow } = await shopWithGood();
    call('goods.saveRecipeText', { goodId, method: 'Mix' });
    call('goods.createRecipeDoc', { goodId });
    const first = goodRow().recipe_doc_id ?? '';
    call('goods.saveRecipeText', { goodId, method: 'Mix\nBake' });
    expect(errorText(call('goods.createRecipeDoc', { goodId }))).toBe('');
    expect(goodRow().recipe_doc_id).toBe(first);
    expect(env.files.get(first)?.content).toContain('<li>Bake</li>');
    expect([...env.files.values()].filter((item) => item.name === 'Recipe: Sourdough')).toHaveLength(1);

    const item = env.files.get(first);
    if (item) item.trashed = true;
    expect(errorText(call('goods.createRecipeDoc', { goodId }))).toBe('');
    expect(goodRow().recipe_doc_id).not.toBe(first);
  });

  it('won’t rewrite an older Doc whose steps aren’t in BakeDesk yet, so they aren’t lost', async () => {
    const { env, call, goodId, goodRow } = await shopWithGood();
    const docId = env.drive.createDoc('x', 'Recipe: Sourdough', '<h2>Method</h2><p>Hand-written steps</p>');
    env.tabs.updateCells('Goods', 0, { recipe_doc_id: docId });
    expect(errorText(call('goods.createRecipeDoc', { goodId }))).toMatch(/^CONFLICT: .*copyRecipesFromDocs/);
    expect(env.files.get(docId)?.content).toContain('Hand-written steps');
    expect(goodRow().recipe_doc_id).toBe(docId);
  });

  it('refuses a good that is gone', async () => {
    const { call } = await shopWithGood();
    expect(errorText(call('goods.createRecipeDoc', { goodId: 'nope' }))).toMatch(/^NOT_FOUND/);
  });
});

describe('copyRecipesFromDocs (FB-11)', () => {
  it('copies the method and notes of each older Doc into BakeDesk once, and leaves the Doc alone', async () => {
    const { env, goodId, goodRow } = await shopWithGood();
    const html = '<h2>Ingredients</h2><table><tr><td>Flour</td></tr></table><h2>Method</h2><ol><li>Mix</li></ol><h2>Notes</h2><p>Freezes well</p>';
    const docId = env.drive.createDoc('x', 'Recipe', html);
    env.tabs.updateCells('Goods', 0, { recipe_doc_id: docId });

    const result = copyRecipesFromDocs(env);
    expect(result).toEqual({ copied: ['Sourdough'], guessed: [], empty: [], failed: [] });
    expect(goodRow()).toMatchObject({ good_id: goodId, recipe_method: 'Mix', recipe_notes: 'Freezes well' });
    expect(env.files.get(docId)?.content).toBe(html);
    expect(describeCopyRecipes(result)).toMatch(/^Copied the method and notes for 1 good into BakeDesk/);

    env.tabs.updateCells('Goods', 0, { recipe_method: 'Changed in BakeDesk' });
    expect(copyRecipesFromDocs(env)).toEqual({ copied: [], guessed: [], empty: [], failed: [] });
    expect(goodRow().recipe_method).toBe('Changed in BakeDesk');
  });

  it('lists Docs it had to guess at, Docs with nothing in them and Docs it could not open', async () => {
    const { env } = await shopWithGood();
    env.tabs.updateCells('Goods', 0, { recipe_doc_id: env.drive.createDoc('x', 'Recipe', '<h1>Sourdough</h1><ol><li>Mix</li></ol>') });
    expect(copyRecipesFromDocs(env).guessed).toEqual(['Sourdough']);

    const empty = await shopWithGood();
    empty.env.tabs.updateCells('Goods', 0, { recipe_doc_id: empty.env.drive.createDoc('x', 'Recipe', '<h1>Sourdough</h1>') });
    expect(copyRecipesFromDocs(empty.env).empty).toEqual(['Sourdough']);

    const gone = await shopWithGood();
    gone.env.tabs.updateCells('Goods', 0, { recipe_doc_id: 'missing-doc' });
    const result = copyRecipesFromDocs(gone.env);
    expect(result.failed).toEqual([expect.stringMatching(/^Sourdough: .*trash/)]);
    expect(describeCopyRecipes(result)).toContain('Not copied');
  });
});

describe('goods.recipePreview', () => {
  it('returns the Doc as HTML', async () => {
    const { call, goodId } = await shopWithGood();
    call('goods.createRecipeDoc', { goodId });
    const reply = call('goods.recipePreview', { goodId });
    expect(errorText(reply)).toBe('');
    expect(recipePreviewDataSchema.parse(dataOf(reply)).html).toContain('<h2>Method</h2>');
  });

  it('says when there is no Doc, or it was trashed, or it is too big', async () => {
    const { env, call, goodId, goodRow } = await shopWithGood();
    expect(errorText(call('goods.recipePreview', { goodId }))).toMatch(/^NOT_FOUND/);
    call('goods.createRecipeDoc', { goodId });
    const item = env.files.get(goodRow().recipe_doc_id ?? '');
    if (!item) throw new Error('no doc');
    item.content = 'x'.repeat(600_000);
    expect(errorText(call('goods.recipePreview', { goodId }))).toMatch(/too long to preview/);
    item.trashed = true;
    expect(errorText(call('goods.recipePreview', { goodId }))).toMatch(/^NOT_FOUND/);
  });
});

describe('goods.renameIngredient (INGREDIENTS-01)', () => {
  async function shopWithRecipes() {
    const shop = await shopWithGood();
    const second = goodsSaveDataSchema.parse(dataOf(shop.call('goods.save', { good: { name: 'Pecan pie', priceType: 'variable' } }))).goodId;
    shop.call('goods.saveIngredients', { goodId: shop.goodId, ingredients: [{ ingredient: 'AP flour', qty: 500, unit: 'g' }, { ingredient: 'Water' }] });
    shop.call('goods.saveIngredients', { goodId: second, ingredients: [{ ingredient: 'Butter' }, { ingredient: 'ap  FLOUR', note: 'sifted' }] });
    const allergensOf = (goodId: string) => shop.env.tabs.readRows('Goods').find((row) => row.good_id === goodId)?.allergens ?? '';
    return { ...shop, second, allergensOf };
  }

  it('renames the ingredient in every good, ignoring capitals and spaces, and keeps amounts and notes', async () => {
    const { env, call, goodId, second, ingredientRows } = await shopWithRecipes();
    const reply = call('goods.renameIngredient', { from: 'AP flour', to: 'All-purpose flour' });
    expect(errorText(reply)).toBe('');
    expect(ingredientRows().map((row) => [row.good_id, row.line_no, row.ingredient, row.qty, row.note])).toEqual([
      [goodId, '1', 'All-purpose flour', '500', ''],
      [goodId, '2', 'Water', '', ''],
      [second, '1', 'Butter', '', ''],
      [second, '2', 'All-purpose flour', '', 'sifted'],
    ]);
    const data = goodsRenameIngredientDataSchema.parse(dataOf(reply));
    expect(data.changedGoods).toBe(2);
    expect(data.ingredients.filter((line) => line.ingredient === 'All-purpose flour')).toHaveLength(2);
    expect(env.tabs.readRows('Log').at(-1)).toMatchObject({ action: 'goods.renameIngredient', message: 'Renamed “AP flour” to “All-purpose flour” in 2 goods.' });
  });

  it('brings each changed good’s Allergens up to date', async () => {
    const { call, goodId, second, allergensOf } = await shopWithRecipes();
    expect(allergensOf(second)).toBe('Wheat, Milk');
    call('goods.renameIngredient', { from: 'Butter', to: 'Vegan butter' });
    expect(allergensOf(second)).toBe('Wheat');
    call('goods.renameIngredient', { from: 'Water', to: 'Whole milk' });
    expect(allergensOf(goodId)).toBe('Wheat, Milk');
  });

  it('prefixes formula characters and refuses bad names', async () => {
    const { call, goodId, ingredientRows } = await shopWithRecipes();
    call('goods.renameIngredient', { from: 'Water', to: '=Milk' });
    expect(ingredientRows().find((row) => row.good_id === goodId && row.line_no === '2')?.ingredient).toBe("'=Milk");
    expect(errorText(call('goods.renameIngredient', { from: 'Water', to: ' ' }))).toMatch(/^BAD_REQUEST/);
    expect(errorText(call('goods.renameIngredient', { from: 'Salt', to: 'x'.repeat(81) }))).toMatch(/^BAD_REQUEST/);
    expect(errorText(call('goods.renameIngredient', { from: 'Butter', to: ' Butter ' }))).toMatch(/^BAD_REQUEST/);
  });

  it('says so when no recipe uses the name', async () => {
    const { call } = await shopWithRecipes();
    expect(errorText(call('goods.renameIngredient', { from: 'Saffron', to: 'Salt' }))).toMatch(/^NOT_FOUND/);
  });
});
