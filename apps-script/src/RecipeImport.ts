/** Editor-only imports and explicitly approved, guarded recovery. No HTTP action calls this module. */
import { importedRecipeContent, recipeImportMarker, recipeImportRequestSchema, type RecipeImportBatch, type RecipeRecoveryRequest, type ReviewedRecipe } from '../../src/logic/recipeImport';
import { goodsSaveIngredientsPayload } from '../../src/logic/goodsContracts';
import { toCell, type CellValue } from '../../src/logic/sheetCells';
import { mergeAllergens } from '../../src/logic/allergens';
import { MAX_RECIPE_TEXT, methodText, recipeDocUrl } from '../../src/logic/recipe';
import { ShopError, type ShopEnv } from './Env';
import { saveGoodLocked } from './Goods';
import { clearStorefrontCache } from './Settings';
import { appendRows, checkTab, parsePayload, updateRow } from './Table';

interface ImportResult {
  key: string;
  state: 'reserved' | 'incomplete' | 'verified' | 'publishing' | 'published';
  goodId: string;
  docId: string;
}

function checkShop(env: ShopEnv): void {
  if (!env.setupComplete()) throw new ShopError('BAD_REQUEST', 'Set up this shop before importing recipes.');
  for (const tab of ['Goods', 'RecipeIngredients', 'Settings', 'Categories', 'Tags', 'Log'] as const) checkTab(env, tab);
}

/** The method and notes saved on the good, in the same form the recipe tab edits (FB-11). */
function recipeText(recipe: ReviewedRecipe) {
  const content = importedRecipeContent(recipe);
  return { recipe_method: methodText(content.method), recipe_notes: content.notes.join('\n') };
}

const hasRecipeText = (row: Record<string, string> | undefined) =>
  (row?.recipe_method ?? '').trim() !== '' || (row?.recipe_notes ?? '').trim() !== '';

function preflight(batch: RecipeImportBatch, env: ShopEnv): void {
  checkShop(env);
  const rows = env.tabs.readRows('Goods');
  for (const recipe of batch.recipes) {
    const text = recipeText(recipe);
    if (text.recipe_method.length > MAX_RECIPE_TEXT || text.recipe_notes.length > MAX_RECIPE_TEXT) {
      throw new ShopError('BAD_REQUEST', `The method or notes for "${recipe.name}" are too long. Shorten them; nothing was saved.`);
    }
    const marker = recipeImportMarker(batch.batchId, recipe.key);
    if (rows.some((row) => sameCell((row.name ?? '').trim().toLowerCase(), recipe.name.toLowerCase()) || (row.internal_notes ?? '').includes(marker))) {
      throw new ShopError('CONFLICT', `A good or import key for "${recipe.name}" is already present. Review the existing record; nothing was replaced.`);
    }
  }
}

/** Compare text, not the formatting Google adds to exported HTML. Decode only after removing actual markup. */
function docText(html: string): string {
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', deg: '\u00b0' };
  return html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(?:p|li|h[1-6]|td|tr)>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|deg);/gi, (whole, entity: string) => {
      if (!entity.startsWith('#')) return entities[entity.toLowerCase()] ?? whole;
      const code = entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }).replace(/\s+/g, ' ').trim();
}

const plainText = (text: string) => text.replace(/\s+/g, ' ').trim();

const sameCell = (saved: string | undefined, expected: CellValue) =>
  saved === toCell(expected) || (typeof expected === 'string' && saved === expected);

/** Auto allergens for a new imported good (ALLERGEN-01). */
const importedAllergens = (recipe: ReviewedRecipe) => mergeAllergens('', [], recipe.ingredients.map((line) => line.ingredient));

function verifySavedFields(recipe: ReviewedRecipe, result: ImportResult, env: ShopEnv, state: 'reserved' | 'complete'): void {
  const good = env.tabs.readRows('Goods').find((row) => row.good_id === result.goodId);
  const lines = env.tabs.readRows('RecipeIngredients').filter((row) => row.good_id === result.goodId);
  const expectedLines = state === 'reserved' ? [] : recipe.ingredients.map((line, index) => ({
    line_no: index + 1, ingredient: line.ingredient, qty: line.qty, unit: line.unit, note: line.note,
  }));
  const expectedGood = {
    name: recipe.name, status: 'Hidden', featured: false, show_ingredients: false, sellable: true,
    price_type: 'variable', price: null, unit_label: '', pieces_per_unit: null, min_qty: null, max_qty: null, qty_step: null,
    category_id: '', tag_ids: '', allergens: state === 'reserved' ? '' : importedAllergens(recipe), instant_invoice: false, allow_inspiration_photos: false,
    recipe_doc_id: result.docId, recipe_url: result.docId ? recipeDocUrl(result.docId) : '',
    yield_qty: state === 'reserved' ? null : recipe.yieldQty, yield_unit: state === 'reserved' ? '' : recipe.yieldUnit,
    // Older imports kept the method and notes in a Doc instead (FB-11).
    ...(state === 'reserved' || result.docId ? { recipe_method: '', recipe_notes: '' } : recipeText(recipe)),
  };
  if (!good || !Object.entries(expectedGood).every(([key, value]) => sameCell(good[key], value))
    || lines.length !== expectedLines.length
    || !expectedLines.every((line, index) => Object.entries(line).every(([key, value]) => sameCell(lines[index]?.[key], value)))) {
    throw new ShopError('SERVER', 'The saved recipe did not match the reviewed data. Keep it Hidden and reconcile before retrying.');
  }
}

function verifyRecipe(recipe: ReviewedRecipe, result: ImportResult, env: ShopEnv): void {
  verifySavedFields(recipe, result, env, 'complete');
  if (!result.docId) return;
  const text = docText(env.drive.exportHtml(result.docId));
  const content = importedRecipeContent(recipe);
  const expected = [recipe.name, ...content.method.flatMap((section) => [section.heading, ...section.steps]), ...content.notes];
  if (!expected.every((part) => text.includes(plainText(part)))) {
    throw new ShopError('SERVER', 'The saved Doc could not be fully verified. Keep the good Hidden and check its Doc before retrying.');
  }
}

function fillRecipeDetails(recipe: ReviewedRecipe, result: ImportResult, env: ShopEnv): void {
  result.state = 'incomplete';
  const ingredients = parsePayload(goodsSaveIngredientsPayload, { goodId: result.goodId, ...recipe });
  env.withLock(() => {
    verifySavedFields(recipe, result, env, 'reserved');
    appendRows(env, 'RecipeIngredients', ingredients.ingredients.map((line, index) => ({
      good_id: result.goodId, line_no: index + 1, ingredient: line.ingredient, qty: line.qty, unit: line.unit, note: line.note,
    })));
    if (!updateRow(env, 'Goods', 'good_id', result.goodId, {
      yield_qty: ingredients.yieldQty, yield_unit: ingredients.yieldUnit, allergens: importedAllergens(recipe),
      ...recipeText(recipe), updated_at: env.now().toISOString(),
    })) throw new ShopError('CONFLICT', 'The good disappeared while its recipe was saved. Reconcile before continuing.');
  });
  verifyRecipe(recipe, result, env);
  result.state = 'verified';
}

const recoveryMarker = (batchId: string) => `[recipe-recovery-started:${batchId}]`;

function checkRecovery(batch: RecipeImportBatch, results: ImportResult[], env: ShopEnv): void {
  checkShop(env);
  const rows = env.tabs.readRows('Goods');
  if (rows.some((row) => (row.internal_notes ?? '').includes(recoveryMarker(batch.batchId)))) {
    throw new ShopError('CONFLICT', 'Recovery was already attempted. Do not rerun it; reconcile the previous result.');
  }
  const imported = rows.filter((row) => (row.internal_notes ?? '').includes(`[recipe-import:${batch.batchId}:`));
  if (imported.length !== results.length || imported.some((row) => !results.some((result) => result.goodId === row.good_id))) {
    throw new ShopError('CONFLICT', 'Recovery must account for the whole original batch. Reconcile all its existing Goods.');
  }
  for (const recipe of batch.recipes) {
    const result = results.find((item) => item.key === recipe.key);
    const matches = rows.filter((row) => (row.internal_notes ?? '').includes(recipeImportMarker(batch.batchId, recipe.key)));
    if (!result || matches.length !== 1 || matches[0]?.good_id !== result.goodId) {
      throw new ShopError('CONFLICT', 'The recovery IDs do not uniquely match the original import. Nothing was replaced.');
    }
    if (result.docId || hasRecipeText(matches[0])) {
      verifyRecipe(recipe, result, env);
      result.state = 'verified';
    } else {
      verifySavedFields(recipe, result, env, 'reserved');
    }
  }
}

function recoverRecipeBatch(request: RecipeRecoveryRequest, env: ShopEnv, sheetId: string) {
  const results: ImportResult[] = request.records.map((record) => ({ ...record, state: record.docId ? 'incomplete' : 'reserved' }));
  checkRecovery(request.batch, results, env);
  if (request.mode === 'recover-preview') {
    return {
      ok: true, mode: request.mode, sheetId, publish: request.batch.publish === true,
      existingGoods: results.length, keepExistingDocs: results.filter((result) => result.state === 'verified').length,
      fillMissingRecipes: results.filter((result) => result.state !== 'verified').length,
      message: 'Recovery preview only. Existing records checked; no data changed.', results,
    };
  }
  try {
    env.withLock(() => {
      checkRecovery(request.batch, results, env);
      const first = results[0];
      const row = env.tabs.readRows('Goods').find((good) => good.good_id === first?.goodId);
      if (!first || !row || !updateRow(env, 'Goods', 'good_id', first.goodId, {
        internal_notes: `${row.internal_notes ?? ''}\n${recoveryMarker(request.batch.batchId)}`,
      })) throw new ShopError('CONFLICT', 'Recovery could not be reserved. Reconcile before continuing.');
      const saved = env.tabs.readRows('Goods').find((good) => good.good_id === first.goodId);
      if (!(saved?.internal_notes ?? '').includes(recoveryMarker(request.batch.batchId))) {
        throw new ShopError('SERVER', 'The recovery reservation could not be verified. Do not rerun it.');
      }
    });
    for (const recipe of request.batch.recipes) {
      const result = results.find((item) => item.key === recipe.key);
      if (!result) throw new ShopError('SERVER', 'A recovery record is missing.');
      if (result.state !== 'verified') fillRecipeDetails(recipe, result, env);
    }
    for (const recipe of request.batch.recipes) {
      const result = results.find((item) => item.key === recipe.key);
      if (!result) throw new ShopError('SERVER', 'A recovery record is missing.');
      verifyRecipe(recipe, result, env);
    }
    if (request.batch.publish) publishRecipes(request.batch, results, env);
    return {
      ok: true, mode: request.mode, sheetId,
      message: request.batch.publish ? 'Recovery verified and published. Existing Goods and recipes were preserved.' : 'Recovery verified. All Goods remain Hidden.',
      results,
    };
  } catch (error) {
    env.logError(`Recipe recovery ${request.batch.batchId} stopped. Reconcile its result before continuing.`);
    const warning = results.some((result) => result.state === 'publishing' || result.state === 'published')
      ? ' Some Goods may already be Active; check their statuses.' : '';
    return {
      ok: false, mode: request.mode, sheetId, results,
      message: `Recovery stopped. Do not rerun it. ${error instanceof Error ? error.message : String(error)} Unreported writes may exist; preserve these IDs and reconcile.${warning}`,
    };
  }
}

function publishRecipes(batch: RecipeImportBatch, results: ImportResult[], env: ShopEnv): void {
  try {
    env.withLock(() => {
      const before = env.tabs.readRows('Goods');
      for (const result of results) {
        const good = before.find((row) => row.good_id === result.goodId);
        if (result.state !== 'verified' || good?.status !== 'Hidden' || good.recipe_doc_id !== result.docId
          || !(good.internal_notes ?? '').includes(recipeImportMarker(batch.batchId, result.key))) {
          throw new ShopError('CONFLICT', 'An imported good changed before publication. Review its status before continuing.');
        }
      }
      for (const result of results) {
        result.state = 'publishing';
        if (!updateRow(env, 'Goods', 'good_id', result.goodId, { status: 'Active', updated_at: env.now().toISOString() })) {
          throw new ShopError('CONFLICT', 'An imported good is no longer in the Sheet. Reconcile before retrying.');
        }
      }
      const after = env.tabs.readRows('Goods');
      for (const result of results) {
        const good = after.find((row) => row.good_id === result.goodId);
        if (good?.status !== 'Active' || good.recipe_doc_id !== result.docId) {
          throw new ShopError('SERVER', 'The published status could not be verified. Reconcile before retrying.');
        }
        result.state = 'published';
      }
    });
  } finally {
    clearStorefrontCache(env);
  }
}

export function importRecipeBatch(payload: unknown, env: ShopEnv, sheetId: string) {
  const request = parsePayload(recipeImportRequestSchema, payload);
  if ('expectedSheetId' in request && request.expectedSheetId !== undefined && request.expectedSheetId !== sheetId) {
    throw new ShopError('BAD_REQUEST', 'The destination Sheet does not match the preview. Run preview again in the correct shop.');
  }
  if (request.mode === 'recover-preview' || request.mode === 'recover-apply') return recoverRecipeBatch(request, env, sheetId);
  preflight(request.batch, env);
  if (request.mode === 'preview') {
    return { ok: true, mode: request.mode, sheetId, publish: request.batch.publish === true, message: 'Preview only. No data changed.', results: request.batch.recipes.map(({ key, name }) => ({ key, name })) };
  }

  const results: ImportResult[] = [];
  try {
    env.withLock(() => {
      preflight(request.batch, env);
      for (const recipe of request.batch.recipes) {
        const goodId = saveGoodLocked({ good: {
          name: recipe.name, status: 'Hidden', priceType: 'variable', price: null,
          featured: false, showIngredients: false, instantInvoice: false, allowInspirationPhotos: false,
          internalNotes: `${recipeImportMarker(request.batch.batchId, recipe.key)}\nImported recipe. Sale settings and allergens have not been reviewed.`,
        } }, env);
        results.push({ key: recipe.key, state: 'reserved', goodId, docId: '' });
      }
    });
    clearStorefrontCache(env);
    for (const result of results) {
      const recipe = request.batch.recipes.find((item) => item.key === result.key);
      if (!recipe) throw new ShopError('SERVER', 'The reviewed recipe is missing from this batch.');
      fillRecipeDetails(recipe, result, env);
    }
    if (request.batch.publish) publishRecipes(request.batch, results, env);
    return {
      ok: true, mode: request.mode, sheetId,
      message: request.batch.publish
        ? 'Saved, read back and published. All imported Goods are Active; their recipes stay private.'
        : 'Saved and read back. All imported Goods remain Hidden.',
      results,
    };
  } catch (error) {
    if (results.length === 0 && error instanceof ShopError && error.code === 'CONFLICT') throw error;
    // An append may have succeeded before its response failed. Report marker matches without retrying.
    let reconciliationMessage = '';
    try {
      const missing = request.batch.recipes.filter((recipe) => !results.some((result) => result.key === recipe.key));
      if (missing.length > 0) {
        const rows = env.tabs.readRows('Goods');
        for (const recipe of missing) {
          const row = rows.find((good) => (good.internal_notes ?? '').includes(recipeImportMarker(request.batch.batchId, recipe.key)));
          if (row) results.push({ key: recipe.key, state: 'incomplete', goodId: row.good_id ?? '', docId: row.recipe_doc_id ?? '' });
        }
      }
    } catch (reconciliationError) {
      reconciliationMessage = ` Reconciliation also failed: ${reconciliationError instanceof Error ? reconciliationError.message : String(reconciliationError)}; unreported writes may exist.`;
    }
    env.logError(`Recipe import ${request.batch.batchId} stopped. Reconcile its result before retrying.`);
    const publicationWarning = results.some((result) => result.state === 'publishing' || result.state === 'published')
      ? ' Some new Goods may already be Active; check their statuses.' : '';
    return {
      ok: false, mode: request.mode, sheetId, results,
      message: `Import stopped; some writes may have succeeded. Do not rerun this batch. ${error instanceof Error ? error.message : String(error)}${reconciliationMessage}${publicationWarning}`,
    };
  }
}
