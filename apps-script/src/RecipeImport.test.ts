import { describe, expect, it } from 'vitest';
import { recipeBatchFixture } from '../../tests/fixtures/recipeImport';
import { handleRequest } from './Main';
import { importRecipeBatch } from './RecipeImport';
import { signedInShop, type TestEnv } from './testEnv';

const sheetId = 'synthetic-sheet';

/** Runs `change` on Goods writes that save a recipe's method (FB-11), and counts them. */
function onRecipeTextWrite(env: TestEnv, change: (write: () => void, count: number) => void) {
  const update = env.tabs.updateCells;
  let count = 0;
  env.tabs.updateCells = (tab, index, cells) => {
    if (tab === 'Goods' && cells.recipe_method !== undefined) change(() => update(tab, index, cells), ++count);
    else update(tab, index, cells);
  };
  return () => count;
}

const docsMade = (env: TestEnv) => [...env.files.values()].filter((file) => file.content !== undefined).length;

async function stoppedRecipeImport() {
  const { env, call } = await signedInShop();
  const batch = { ...recipeBatchFixture(), publish: true };
  batch.recipes.push({ ...structuredClone(batch.recipes[0]!), key: 'second-cookie', name: 'Second cookie' });
  const append = env.tabs.appendRows;
  let lines = 0;
  env.tabs.appendRows = (tab, rows) => {
    if (tab === 'RecipeIngredients' && ++lines === 2) throw new Error('Second recipe could not be saved');
    append(tab, rows);
  };
  expect(importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId).ok).toBe(false);
  env.tabs.appendRows = append;
  const records = env.tabs.readRows('Goods').map((good, index) => ({
    key: batch.recipes[index]!.key, goodId: good.good_id!, docId: good.recipe_doc_id ?? '',
  }));
  return { env, call, batch, records };
}

describe('explicitly approved recipe recovery', () => {
  it('previews without writes and fills only missing recipes using the existing Goods', async () => {
    const { env, call, batch, records } = await stoppedRecipeImport();
    const before = JSON.stringify([[...env.sheet], [...env.files], [...env.store]]);
    const firstLines = env.tabs.readRows('RecipeIngredients');
    const firstMethod = env.tabs.readRows('Goods')[0]?.recipe_method;
    const request = { expectedSheetId: sheetId, batch, records };

    expect(importRecipeBatch({ ...request, mode: 'recover-preview' }, env, sheetId)).toMatchObject({
      ok: true, mode: 'recover-preview', existingGoods: 2, keepExistingDocs: 1, fillMissingRecipes: 1,
      results: [{ state: 'verified' }, { state: 'reserved' }],
    });
    expect(JSON.stringify([[...env.sheet], [...env.files], [...env.store]])).toBe(before);
    expect(importRecipeBatch({ ...request, mode: 'recover-apply' }, env, sheetId)).toMatchObject({
      ok: true, results: [{ state: 'published' }, { state: 'published' }],
    });
    expect(env.tabs.readRows('Goods').map((good) => good.good_id)).toEqual(records.map((record) => record.goodId));
    expect(env.tabs.readRows('RecipeIngredients').filter((line) => line.good_id === records[0]!.goodId)).toEqual(firstLines);
    expect(env.tabs.readRows('Goods')[0]?.recipe_method).toBe(firstMethod);
    expect(env.tabs.readRows('Goods')[1]?.recipe_method).toBe('## Dough\nMix the ingredients.\nBake until set.');
    expect(docsMade(env)).toBe(0);
    expect(JSON.stringify(call('storefront.get', {}))).toContain('Second cookie');
    expect(() => importRecipeBatch({ ...request, mode: 'recover-apply' }, env, sheetId)).toThrow(/already|reconcile/i);
  });

  it.each(['destination', 'record', 'doc', 'duplicate', 'missing'])('refuses a mismatched recovery %s before writing', async (problem) => {
    const { env, batch, records } = await stoppedRecipeImport();
    const request = { mode: 'recover-apply', expectedSheetId: sheetId, batch, records };
    if (problem === 'destination') request.expectedSheetId = 'other-sheet';
    if (problem === 'record') records[1]!.goodId = 'different-good';
    if (problem === 'doc') records[0]!.docId = 'different-doc';
    if (problem === 'duplicate') records[1]!.goodId = records[0]!.goodId;
    if (problem === 'missing') records.pop();
    const before = JSON.stringify([[...env.sheet], [...env.files], [...env.store]]);
    expect(() => importRecipeBatch(request, env, sheetId)).toThrow();
    expect(JSON.stringify([[...env.sheet], [...env.files], [...env.store]])).toBe(before);
  });

  it.each(['ingredient', 'yield', 'recipe-text', 'marker'])('preserves unexpected existing %s rather than overwriting it', async (change) => {
    const { env, batch, records } = await stoppedRecipeImport();
    if (change === 'ingredient') env.tabs.appendRows('RecipeIngredients', [{ good_id: records[1]!.goodId, ingredient: 'Owner addition', line_no: '1' }]);
    if (change === 'yield') env.tabs.updateCells('Goods', 1, { yield_qty: '99' });
    if (change === 'recipe-text') env.tabs.updateCells('Goods', 0, { recipe_method: 'Owner changed this recipe' });
    if (change === 'marker') env.tabs.updateCells('Goods', 1, { internal_notes: 'Unrelated good' });
    const before = JSON.stringify([[...env.sheet], [...env.files], [...env.store]]);
    expect(() => importRecipeBatch({ mode: 'recover-apply', expectedSheetId: sheetId, batch, records }, env, sheetId)).toThrow();
    expect(JSON.stringify([[...env.sheet], [...env.files], [...env.store]])).toBe(before);
  });

  it('refuses a subset that leaves other Goods from the original batch unaccounted for', async () => {
    const { env, batch, records } = await stoppedRecipeImport();
    const before = JSON.stringify([[...env.sheet], [...env.files], [...env.store]]);
    expect(() => importRecipeBatch({
      mode: 'recover-apply', expectedSheetId: sheetId,
      batch: { ...batch, recipes: batch.recipes.slice(0, 1) }, records: records.slice(0, 1),
    }, env, sheetId)).toThrow(/whole original batch/i);
    expect(JSON.stringify([[...env.sheet], [...env.files], [...env.store]])).toBe(before);
  });

  it('does not retry after an uncertain recovery write', async () => {
    const { env, batch, records } = await stoppedRecipeImport();
    const attempts = onRecipeTextWrite(env, (write) => {
      write();
      throw new Error('Connection lost after saving the recipe');
    });
    const request = { mode: 'recover-apply', expectedSheetId: sheetId, batch, records };
    expect(importRecipeBatch(request, env, sheetId)).toMatchObject({
      ok: false, results: [{ state: 'verified' }, { goodId: records[1]!.goodId, state: 'incomplete' }],
    });
    expect(() => importRecipeBatch(request, env, sheetId)).toThrow(/already|reconcile/i);
    expect(attempts()).toBe(1);
    expect(env.tabs.readRows('Goods').map((good) => good.status)).toEqual(['Hidden', 'Hidden']);
  });

  it('refuses another recovery after its reservation write has an uncertain outcome', async () => {
    const { env, batch, records } = await stoppedRecipeImport();
    const update = env.tabs.updateCells;
    env.tabs.updateCells = (tab, index, cells) => {
      update(tab, index, cells);
      if (tab === 'Goods' && cells.internal_notes?.includes('[recipe-recovery-started:')) {
        throw new Error('Connection lost after reservation');
      }
    };
    const request = { mode: 'recover-apply', expectedSheetId: sheetId, batch, records };
    expect(importRecipeBatch(request, env, sheetId).ok).toBe(false);
    expect(() => importRecipeBatch(request, env, sheetId)).toThrow(/already|reconcile/i);
    expect(env.tabs.readRows('RecipeIngredients')).toHaveLength(1);
    expect(docsMade(env)).toBe(0);
  });

  it('rechecks the whole recovery under the lock before claiming it', async () => {
    const { env, batch, records } = await stoppedRecipeImport();
    const lock = env.withLock;
    env.withLock = (work) => lock(() => {
      env.tabs.updateCells('Goods', 1, { yield_qty: '99' });
      return work();
    });
    const result = importRecipeBatch({ mode: 'recover-apply', expectedSheetId: sheetId, batch, records }, env, sheetId);
    expect(result.ok).toBe(false);
    expect(env.tabs.readRows('Goods')[1]?.yield_qty).toBe('99');
    expect(env.tabs.readRows('RecipeIngredients')).toHaveLength(1);
    expect(docsMade(env)).toBe(0);
  });

  it('leaves Goods and ingredients outside the approved recovery unchanged', async () => {
    const { env, batch, records } = await stoppedRecipeImport();
    env.tabs.appendRows('Goods', [{ good_id: 'outside', name: 'Owner good', status: 'Active', price: '500' }]);
    env.tabs.appendRows('RecipeIngredients', [{ good_id: 'outside', line_no: '1', ingredient: 'Owner ingredient', qty: '42' }]);
    const good = env.tabs.readRows('Goods').find((row) => row.good_id === 'outside');
    const line = env.tabs.readRows('RecipeIngredients').find((row) => row.good_id === 'outside');
    expect(importRecipeBatch({ mode: 'recover-apply', expectedSheetId: sheetId, batch, records }, env, sheetId).ok).toBe(true);
    expect(env.tabs.readRows('Goods').find((row) => row.good_id === 'outside')).toEqual(good);
    expect(env.tabs.readRows('RecipeIngredients').find((row) => row.good_id === 'outside')).toEqual(line);
  });
});

describe('editor-only recipe import', () => {
  it('saves the method and notes on the good as text and makes no Doc', async () => {
    const { env } = await signedInShop();
    const batch = recipeBatchFixture();
    batch.recipes[0]!.method[0]!.steps = ['Preheat the oven to 175\u00b0C.'];

    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);

    expect(result).toMatchObject({ ok: true, results: [{ state: 'verified', docId: '' }] });
    const good = env.tabs.readRows('Goods')[0];
    expect(good?.recipe_method).toBe('## Dough\nPreheat the oven to 175\u00b0C.');
    expect(good?.recipe_notes).toMatch(/^Keep covered\.\nSource files: synthetic-page\.jpg\n/);
    expect(good?.recipe_doc_id).toBe('');
    expect(docsMade(env)).toBe(0);
  });

  it('refuses a method too long to save before writing', async () => {
    const { env } = await signedInShop();
    const batch = recipeBatchFixture();
    batch.recipes[0]!.method[0]!.steps = Array.from({ length: 6 }, () => 'x'.repeat(4000));
    const before = JSON.stringify([...env.sheet]);
    expect(() => importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId)).toThrow(/too long/i);
    expect(JSON.stringify([...env.sheet])).toBe(before);
  });

  it('still rejects a changed temperature and does not imply publication started', async () => {
    const { env } = await signedInShop();
    const batch = { ...recipeBatchFixture(), publish: true };
    batch.recipes[0]!.method[0]!.steps = ['Preheat the oven to 175\u00b0C.'];
    const readRows = env.tabs.readRows;
    env.tabs.readRows = (tab) => readRows(tab).map((row) => ({ ...row, recipe_method: (row.recipe_method ?? '').replace('175\u00b0C', '180\u00b0C') }));

    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);

    expect(result).toMatchObject({ ok: false, results: [{ state: 'incomplete' }] });
    expect(result.message).toMatch(/did not match the reviewed data/);
    expect(result.message).not.toMatch(/may already be Active/);
    expect(env.tabs.readRows('Goods')[0]?.status).toBe('Hidden');
  });

  it('publishes only after the whole opted-in batch verifies, keeping recipe details private and refreshing the storefront', async () => {
    const { env, call } = await signedInShop();
    const batch = { ...recipeBatchFixture(), publish: true };
    batch.recipes.push({ ...structuredClone(batch.recipes[0]!), key: 'second-cookie', name: 'Second cookie' });
    onRecipeTextWrite(env, (write) => {
      expect(env.tabs.readRows('Goods').every((good) => good.status === 'Hidden')).toBe(true);
      expect(JSON.stringify(call('storefront.get', {}))).not.toContain('Test cookie');
      write();
    });

    expect(importRecipeBatch({ mode: 'preview', batch }, env, sheetId)).toMatchObject({ ok: true, publish: true });
    expect(env.tabs.readRows('Goods')).toHaveLength(0);
    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);

    expect(result).toMatchObject({ ok: true, results: [{ state: 'published' }, { state: 'published' }] });
    const publicReply = JSON.stringify(call('storefront.get', {}));
    expect(publicReply).toContain('Test cookie');
    expect(publicReply).toContain('Second cookie');
    expect(publicReply).not.toContain('synthetic-page.jpg');
    expect(publicReply).not.toContain('recipeDocId');
    expect(publicReply).not.toContain('Mix the ingredients.');
    expect(publicReply).not.toContain('Keep covered.');
    for (const good of env.tabs.readRows('Goods')) {
      expect(good).toMatchObject({ status: 'Active', featured: 'FALSE', show_ingredients: 'FALSE', price: '' });
    }
  });

  it('does not publish any recipe if a later recipe fails verification', async () => {
    const { env } = await signedInShop();
    const batch = { ...recipeBatchFixture(), publish: true };
    batch.recipes.push({ ...structuredClone(batch.recipes[0]!), key: 'second-cookie', name: 'Second cookie' });
    const update = env.tabs.updateCells;
    let writes = 0;
    env.tabs.updateCells = (tab, index, cells) => update(tab, index,
      tab === 'Goods' && cells.recipe_method !== undefined && ++writes === 2 ? { ...cells, recipe_method: 'Changed in transit' } : cells);

    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);

    expect(result).toMatchObject({ ok: false, results: [{ state: 'verified' }, { state: 'incomplete' }] });
    expect(env.tabs.readRows('Goods').map((good) => good.status)).toEqual(['Hidden', 'Hidden']);
  });

  it('reports interrupted publication without retrying and invalidates the storefront cache', async () => {
    const { env, call } = await signedInShop();
    const batch = { ...recipeBatchFixture(), publish: true };
    batch.recipes.push({ ...structuredClone(batch.recipes[0]!), key: 'second-cookie', name: 'Second cookie' });
    const update = env.tabs.updateCells;
    let publications = 0;
    env.tabs.updateCells = (tab, index, cells) => {
      if (tab === 'Goods' && cells.status === 'Active') {
        if (++publications === 2) throw new Error('Publication interrupted');
        expect(JSON.stringify(call('storefront.get', {}))).not.toContain('Test cookie');
      }
      update(tab, index, cells);
    };

    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);

    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/may already be Active/);
    expect(env.tabs.readRows('Goods').map((good) => good.status)).toEqual(['Active', 'Hidden']);
    expect(JSON.stringify(call('storefront.get', {}))).toContain('Test cookie');
    expect(publications).toBe(2);
    expect(() => importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId)).toThrow(/already/i);
  });

  it('previews without changing any Sheet, Drive or cache data', async () => {
    const { env } = await signedInShop();
    env.tabs.appendRows('Goods', [{ good_id: 'broken', name: 'Other', status: 'not-a-status' }]);
    const before = JSON.stringify([...env.sheet]);
    const files = JSON.stringify([...env.files]);
    const cache = JSON.stringify([...env.store]);
    const result = importRecipeBatch({ mode: 'preview', batch: recipeBatchFixture() }, env, sheetId);
    expect(result).toMatchObject({ ok: true, mode: 'preview', sheetId });
    expect(JSON.stringify([...env.sheet])).toBe(before);
    expect(JSON.stringify([...env.files])).toBe(files);
    expect(JSON.stringify([...env.store])).toBe(cache);
  });

  it('checks an independently pinned preview destination before reading or writing shop data', async () => {
    const { env } = await signedInShop();
    const batch = recipeBatchFixture();
    const before = JSON.stringify([[...env.sheet], [...env.files], [...env.store]]);
    expect(importRecipeBatch({ mode: 'preview', expectedSheetId: sheetId, batch }, env, sheetId)).toMatchObject({
      ok: true, mode: 'preview', sheetId,
    });
    const read = env.tabs.readRows;
    env.tabs.readRows = () => { throw new Error('Wrong shop data must not be read'); };
    expect(() => importRecipeBatch({ mode: 'preview', expectedSheetId: 'other-sheet', batch }, env, sheetId)).toThrow(/destination/i);
    expect(() => importRecipeBatch({ mode: 'apply', expectedSheetId: 'other-sheet', batch }, env, sheetId)).toThrow(/destination/i);
    env.tabs.readRows = read;
    expect(JSON.stringify([[...env.sheet], [...env.files], [...env.store]])).toBe(before);
  });

  it('creates Hidden Goods, precise ingredient rows and private recipe text, then reads them back', async () => {
    const { env, call } = await signedInShop();
    const batch = recipeBatchFixture();
    batch.recipes[0]!.ingredients[0]!.ingredient = '=Butter';
    batch.recipes[0]!.method[0]!.steps = ['Mix <script>alert("x")</script> & flour.', 'Bake until set.'];
    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);
    expect(result).toMatchObject({ ok: true, results: [{ state: 'verified' }] });
    const good = env.tabs.readRows('Goods').find((row) => row.name === 'Test cookie');
    expect(good).toMatchObject({
      status: 'Hidden', featured: 'FALSE', show_ingredients: 'FALSE', price_type: 'variable', price: '',
      min_qty: '', max_qty: '', pieces_per_unit: '', allergens: 'Milk', category_id: '', yield_qty: '12',
    });
    expect(env.tabs.readRows('RecipeIngredients')).toEqual([expect.objectContaining({ good_id: good?.good_id, qty: '113', ingredient: "'=Butter", unit: 'g' })]);
    expect(good?.recipe_method).toBe('## Dough\nMix <script>alert("x")</script> & flour.\nBake until set.');
    expect(good?.recipe_notes).toContain('synthetic-page.jpg');
    expect(docsMade(env)).toBe(0);
    const publicReply = call('storefront.get', {});
    expect(JSON.stringify(publicReply)).not.toContain('Test cookie');
    expect(env.mailbox).toHaveLength(0);
  });

  it('blocks malformed batches, duplicate names, repeats and the wrong destination before writing', async () => {
    const { env } = await signedInShop();
    const batch = recipeBatchFixture();
    const before = JSON.stringify([...env.sheet]);
    expect(() => importRecipeBatch({ mode: 'apply', expectedSheetId: 'other-sheet', batch }, env, sheetId)).toThrow(/destination/i);
    expect(() => importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch: { ...batch, recipes: [...batch.recipes, batch.recipes[0]] } }, env, sheetId)).toThrow();
    expect(JSON.stringify([...env.sheet])).toBe(before);
    env.tabs.appendRows('Goods', [{ good_id: 'old', name: ' TEST COOKIE ', status: 'damaged' }]);
    const withOld = JSON.stringify([...env.sheet]);
    expect(() => importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId)).toThrow(/already/i);
    expect(JSON.stringify([...env.sheet])).toBe(withOld);
  });

  it('creates a multi-recipe batch without changing existing Goods or ingredients', async () => {
    const { env } = await signedInShop();
    env.tabs.appendRows('Goods', [{ good_id: 'existing', name: 'Existing good', status: 'Active', price: '500' }]);
    env.tabs.appendRows('RecipeIngredients', [{ good_id: 'existing', line_no: '1', ingredient: 'Existing ingredient', qty: '42', unit: 'g' }]);
    const oldGood = env.tabs.readRows('Goods')[0];
    const oldLine = env.tabs.readRows('RecipeIngredients')[0];
    const batch = recipeBatchFixture();
    batch.recipes.push({ ...structuredClone(batch.recipes[0]!), key: 'second-cookie', name: 'Second cookie' });

    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);

    expect(result).toMatchObject({ ok: true, results: [{ state: 'verified' }, { state: 'verified' }] });
    expect(env.tabs.readRows('Goods')[0]).toEqual(oldGood);
    expect(env.tabs.readRows('RecipeIngredients')[0]).toEqual(oldLine);
    expect(env.tabs.readRows('Goods').slice(1).map((good) => good.recipe_method)).toEqual([
      '## Dough\nMix the ingredients.\nBake until set.', '## Dough\nMix the ingredients.\nBake until set.',
    ]);
    expect(docsMade(env)).toBe(0);
  });

  it('recognizes formula-protected names in a different batch before writing', async () => {
    const { env } = await signedInShop();
    const batch = recipeBatchFixture();
    batch.recipes[0]!.name = '=Test cookie';
    expect(importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId).ok).toBe(true);
    const before = JSON.stringify([...env.sheet]);
    batch.batchId = 'another-batch';
    expect(() => importRecipeBatch({ mode: 'preview', batch }, env, sheetId)).toThrow(/already/i);
    expect(JSON.stringify([...env.sheet])).toBe(before);
  });

  it('retains known IDs if an uncertain append also prevents reconciliation reads', async () => {
    const { env } = await signedInShop();
    const batch = recipeBatchFixture();
    batch.recipes.push({ ...structuredClone(batch.recipes[0]!), key: 'second-cookie', name: 'Second cookie' });
    const append = env.tabs.appendRows;
    const read = env.tabs.readRows;
    let goodsWrites = 0;
    let readsFail = false;
    env.tabs.readRows = (tab) => {
      if (tab === 'Goods' && readsFail) throw new Error('Sheet is unavailable');
      return read(tab);
    };
    env.tabs.appendRows = (tab, rows) => {
      append(tab, rows);
      if (tab === 'Goods' && ++goodsWrites === 2) {
        readsFail = true;
        throw new Error('Connection lost after append');
      }
    };

    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);

    expect(result).toMatchObject({ ok: false, results: [{ key: 'test-cookie', goodId: expect.any(String) }] });
    expect(result.message).toMatch(/unreported writes may exist/i);
    expect(read('Goods')).toHaveLength(2);
  });

  it('verifies formula-protected text when Google returns the text without its display apostrophe', async () => {
    const { env } = await signedInShop();
    const readRows = env.tabs.readRows;
    env.tabs.readRows = (tab) => readRows(tab).map((row) => Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key, value.replace(/^'(?=[=+\-@])/, '')]),
    ));
    const batch = recipeBatchFixture();
    batch.recipes[0]!.ingredients[0]!.ingredient = '=Butter';
    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);
    expect(result.ok).toBe(true);
  });

  it('reports an append that succeeds before its response fails, without retrying it', async () => {
    const { env } = await signedInShop();
    const append = env.tabs.appendRows;
    env.tabs.appendRows = (tab, rows) => {
      append(tab, rows);
      if (tab === 'Goods') throw new Error('Connection lost after append');
    };
    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch: recipeBatchFixture() }, env, sheetId);
    expect(result).toMatchObject({ ok: false, results: [{ state: 'incomplete', goodId: expect.any(String) }] });
    expect(env.tabs.readRows('Goods')).toHaveLength(1);
    expect(env.tabs.readRows('RecipeIngredients')).toHaveLength(0);
  });

  it('rechecks apply preflight inside the lock and refuses missing headers', async () => {
    const { env } = await signedInShop();
    const lock = env.withLock;
    env.withLock = (work) => lock(() => {
      env.tabs.appendRows('Goods', [{ good_id: 'racing', name: 'Test cookie' }]);
      return work();
    });
    expect(() => importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch: recipeBatchFixture() }, env, sheetId)).toThrow(/already/i);
    expect(env.tabs.readRows('Goods')).toHaveLength(1);
    env.sheet.delete('RecipeIngredients');
    expect(() => importRecipeBatch({ mode: 'preview', batch: recipeBatchFixture() }, env, sheetId)).toThrow(/missing/i);
  });

  it('reports partial writes, does not delete assets, and refuses blind reruns', async () => {
    const { env } = await signedInShop();
    onRecipeTextWrite(env, () => { throw new Error('Temporary Sheet failure'); });
    const batch = recipeBatchFixture();
    const result = importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId);
    expect(result).toMatchObject({ ok: false, results: [{ state: 'incomplete', goodId: expect.any(String), docId: '' }] });
    expect(env.tabs.readRows('Goods')[0]?.status).toBe('Hidden');
    expect([...env.files.values()].some((file) => file.trashed)).toBe(false);
    expect(() => importRecipeBatch({ mode: 'apply', expectedSheetId: sheetId, batch }, env, sheetId)).toThrow(/already/i);
    const changed = recipeBatchFixture();
    changed.recipes[0]!.name = 'Renamed candidate';
    expect(() => importRecipeBatch({ mode: 'preview', batch: changed }, env, sheetId)).toThrow(/already/i);
  });

  it('does not expose the importer as an HTTP action, with or without a session', async () => {
    const { env, call } = await signedInShop();
    const payload = { mode: 'apply', expectedSheetId: sheetId, batch: recipeBatchFixture() };
    expect(handleRequest(JSON.stringify({ action: 'recipes.import', payload }), env).ok).toBe(false);
    expect(call('recipes.import', payload).ok).toBe(false);
    expect(call('recipes.recover', { ...payload, mode: 'recover-apply', records: [] }).ok).toBe(false);
    expect(env.tabs.readRows('Goods')).toHaveLength(0);
  });
});
