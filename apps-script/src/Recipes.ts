/**
 * Recipes for goods: the ingredient list, the method and notes, and the recipe Google Doc, a printable copy made only
 * when the baker asks (plan Section 7, P3-T01 part 3, FB-11).
 */
import {
  goodsRecipePayload,
  goodsRenameIngredientPayload,
  goodsSaveIngredientsPayload,
  goodsSaveRecipeTextPayload,
  MAX_RECIPE_HTML,
  type GoodsRenameIngredientData,
  type GoodsSaveData,
  type RecipePreviewData,
} from '../../src/logic/goodsContracts';
import { mergeAllergens } from '../../src/logic/allergens';
import { ingredientKey } from '../../src/logic/ingredientNames';
import { toCell } from '../../src/logic/sheetCells';
import { MAX_RECIPE_TEXT, parseMethod, parseNotes, recipeDocHtml, recipeDocUrl, recipeFromDocHtml } from '../../src/logic/recipe';
import { goodFolder } from './DriveFolders';
import { ShopError, type ShopEnv } from './Env';
import { goodsData, readIngredients } from './Goods';
import { clearStorefrontCache } from './Settings';
import { addSelfAddedColumns, appendRows, checkTab, logLine, parsePayload, updateRow } from './Table';

const goodRow = (env: ShopEnv, goodId: string) =>
  env.tabs.readRows('Goods').find((row) => (row.good_id ?? '').trim() === goodId);

function notFound(): never {
  throw new ShopError('NOT_FOUND', 'That good is no longer in the Sheet. Refresh and try again.');
}

/**
 * Replaces the good's RecipeIngredients rows, its yield and its prep and bake times, and brings its Allergens up to date with the new list
 * (ALLERGEN-01). Other goods' rows are left alone.
 */
export function saveIngredients(payload: unknown, env: ShopEnv): GoodsSaveData {
  const { goodId, yieldQty, yieldUnit, prepMinutes, bakeMinutes, ingredients } = parsePayload(goodsSaveIngredientsPayload, payload);
  env.withLock(() => {
    const good = goodRow(env, goodId) ?? notFound();
    if ((good.kind ?? '').trim().toLowerCase() === 'box') {
      throw new ShopError('BAD_REQUEST', 'A box gets its ingredients from the goods in it.');
    }
    const rows = env.tabs.readRows('RecipeIngredients');
    const before = rows.filter((row) => (row.good_id ?? '').trim() === goodId).map((row) => row.ingredient ?? '');
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      if ((rows[index]?.good_id ?? '').trim() === goodId) env.tabs.deleteRow('RecipeIngredients', index);
    }
    appendRows(
      env,
      'RecipeIngredients',
      ingredients.map((line, index) => ({
        good_id: goodId,
        line_no: index + 1,
        ingredient: line.ingredient,
        qty: line.qty ?? '',
        unit: line.unit,
        note: line.note,
      })),
    );
    // Left out keeps the saved times, so an older admin never clears them (RECIPE-LINK-01).
    if (prepMinutes !== undefined || bakeMinutes !== undefined) addSelfAddedColumns(env, 'Goods');
    updateRow(env, 'Goods', 'good_id', goodId, {
      yield_qty: yieldQty ?? '',
      yield_unit: yieldUnit,
      ...(prepMinutes === undefined ? {} : { prep_minutes: prepMinutes ?? '' }),
      ...(bakeMinutes === undefined ? {} : { bake_minutes: bakeMinutes ?? '' }),
      allergens: mergeAllergens(
        good.allergens ?? '',
        before,
        ingredients.map((line) => line.ingredient),
      ),
      updated_at: env.now().toISOString(),
    });
  });
  clearStorefrontCache(env);
  return { ...goodsData(env, 'goods.saveIngredients'), goodId };
}

/**
 * Renames an ingredient in every recipe that uses it (matching without capitals or extra spaces) and brings each
 * changed good's Allergens up to date. Recipe Docs are left as they are (INGREDIENTS-01).
 */
export function renameIngredient(payload: unknown, env: ShopEnv): GoodsRenameIngredientData {
  const { from, to } = parsePayload(goodsRenameIngredientPayload, payload);
  if (from === to) throw new ShopError('BAD_REQUEST', 'The new name is the same as the old one.');
  const changedGoods = env.withLock(() => {
    checkTab(env, 'RecipeIngredients');
    const key = ingredientKey(from);
    const rows = env.tabs.readRows('RecipeIngredients');
    const before = new Map<string, string[]>();
    rows.forEach((row) => {
      const goodId = (row.good_id ?? '').trim();
      before.set(goodId, [...(before.get(goodId) ?? []), row.ingredient ?? '']);
    });
    const changed = new Set<string>();
    rows.forEach((row, index) => {
      if (ingredientKey(row.ingredient ?? '') !== key) return;
      env.tabs.updateCells('RecipeIngredients', index, { ingredient: toCell(to) });
      changed.add((row.good_id ?? '').trim());
    });
    if (changed.size === 0) throw new ShopError('NOT_FOUND', `No recipe uses “${from}” any more. Refresh and try again.`);
    const now = env.now().toISOString();
    for (const goodId of changed) {
      const good = goodRow(env, goodId);
      if (!good) continue;
      const names = before.get(goodId) ?? [];
      const renamed = names.map((name) => (ingredientKey(name) === key ? to : name));
      updateRow(env, 'Goods', 'good_id', goodId, { allergens: mergeAllergens(good.allergens ?? '', names, renamed), updated_at: now });
    }
    logLine(env, 'info', 'goods.renameIngredient', `Renamed “${from}” to “${to}” in ${changed.size} ${changed.size === 1 ? 'good' : 'goods'}.`);
    return changed.size;
  });
  clearStorefrontCache(env);
  return { ...goodsData(env, 'goods.renameIngredient'), changedGoods };
}

/** Saves the good's method and notes in BakeDesk (FB-11). */
export function saveRecipeText(payload: unknown, env: ShopEnv): GoodsSaveData {
  const { goodId, method, notes } = parsePayload(goodsSaveRecipeTextPayload, payload);
  env.withLock(() => {
    if (!goodRow(env, goodId)) notFound();
    updateRow(env, 'Goods', 'good_id', goodId, { recipe_method: method, recipe_notes: notes, updated_at: env.now().toISOString() });
  });
  return { ...goodsData(env, 'goods.saveRecipeText'), goodId };
}

const savedText = (cell: string | undefined) => (cell ?? '').trim().replace(/^'(?=[=+\-@])/, '');

/**
 * Makes the good's recipe Doc, private to the baker, from its name, yield, ingredients, method and notes; or rewrites
 * the Doc it already has, so each good keeps one (FB-11). An older Doc is only rewritten once BakeDesk holds a method or
 * notes, so steps written in the Doc are never replaced before they are copied in.
 */
export function createRecipeDoc(payload: unknown, env: ShopEnv): GoodsSaveData {
  const { goodId } = parsePayload(goodsRecipePayload, payload);
  const { existing, folderId, name, html } = env.withLock(() => {
    const row = goodRow(env, goodId) ?? notFound();
    const docId = (row.recipe_doc_id ?? '').trim();
    const usable = docId !== '' && env.drive.fileUsable(docId);
    const method = savedText(row.recipe_method);
    const notes = savedText(row.recipe_notes);
    if (usable && method === '' && notes === '') {
      throw new ShopError(
        'CONFLICT',
        'This good’s Doc may still hold steps that aren’t in BakeDesk. Run copyRecipesFromDocs once in the Apps Script editor, so they aren’t replaced.',
      );
    }
    const good = goodsData(env, 'goods.createRecipeDoc').goods.find((item) => item.goodId === goodId);
    const goodName = good?.name ?? (row.name ?? '').trim();
    const lines = readIngredients(env, 'goods.createRecipeDoc').filter((line) => line.goodId === goodId);
    return {
      existing: usable ? docId : '',
      folderId: usable ? '' : goodFolder(env, goodId),
      name: `Recipe: ${goodName}`,
      html: recipeDocHtml({
        name: goodName,
        yieldQty: good?.yieldQty ?? null,
        yieldUnit: good?.yieldUnit ?? '',
        ingredients: lines,
        content: { method: parseMethod(method), notes: parseNotes(notes) },
      }),
    };
  });

  if (existing) {
    env.drive.replaceDoc(existing, html);
    return { ...goodsData(env, 'goods.createRecipeDoc'), goodId };
  }
  const docId = env.drive.createDoc(folderId, name, html);
  try {
    env.withLock(() => {
      if (!goodRow(env, goodId)) notFound();
      updateRow(env, 'Goods', 'good_id', goodId, {
        recipe_doc_id: docId,
        recipe_url: recipeDocUrl(docId),
        updated_at: env.now().toISOString(),
      });
    });
  } catch (error) {
    env.drive.trash(docId);
    throw error;
  }
  return { ...goodsData(env, 'goods.createRecipeDoc'), goodId };
}

/** A good's recipe Doc as HTML. Throws NOT_FOUND when the good has no usable Doc. */
function docHtml(env: ShopEnv, goodId: string): string {
  const docId = ((goodRow(env, goodId) ?? notFound()).recipe_doc_id ?? '').trim();
  if (!docId || !env.drive.fileUsable(docId)) {
    throw new ShopError('NOT_FOUND', 'This good has no recipe Doc yet, or it was moved to the trash.');
  }
  const html = env.drive.exportHtml(docId);
  if (html.length > MAX_RECIPE_HTML) {
    throw new ShopError('BAD_REQUEST', 'This recipe is too long to preview here. Open it in Google Docs instead.');
  }
  return html;
}

export interface CopyRecipesResult {
  /** Goods whose method and notes were copied in under the Doc's own Method label. */
  copied: string[];
  /** Goods with no Method label in the Doc, so the method was guessed from its numbered steps. */
  guessed: string[];
  /** Goods whose Doc had no steps or notes to copy. */
  empty: string[];
  /** One plain-English line for each good that couldn't be copied. */
  failed: string[];
}

/**
 * Run once from the editor (FB-11, D-221): copies the method and notes out of each good's older recipe Doc into
 * BakeDesk, so BakeDesk becomes the only place recipes are written. Only goods with no method and notes yet are
 * filled, so running it again changes nothing. Ingredients are left out: they're already rows in BakeDesk.
 */
export function copyRecipesFromDocs(env: ShopEnv): CopyRecipesResult {
  const result: CopyRecipesResult = { copied: [], guessed: [], empty: [], failed: [] };
  const waiting = env.tabs
    .readRows('Goods')
    .filter((row) => (row.recipe_doc_id ?? '').trim() !== '' && savedText(row.recipe_method) === '' && savedText(row.recipe_notes) === '');
  for (const row of waiting) {
    const goodId = (row.good_id ?? '').trim();
    const name = (row.name ?? '').trim() || goodId;
    try {
      const text = recipeFromDocHtml(docHtml(env, goodId));
      if (text.method === '' && text.notes === '') {
        result.empty.push(name);
        continue;
      }
      if (text.method.length > MAX_RECIPE_TEXT || text.notes.length > MAX_RECIPE_TEXT) {
        throw new ShopError('BAD_REQUEST', 'The Doc is too long to copy. Type its steps into BakeDesk instead.');
      }
      const saved = env.withLock(() => {
        const current = goodRow(env, goodId);
        if (!current || savedText(current.recipe_method) !== '' || savedText(current.recipe_notes) !== '') return false;
        updateRow(env, 'Goods', 'good_id', goodId, { recipe_method: text.method, recipe_notes: text.notes, updated_at: env.now().toISOString() });
        return true;
      });
      if (saved) (text.found ? result.copied : result.guessed).push(name);
    } catch (error) {
      result.failed.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return result;
}

/** The editor log for copyRecipesFromDocs. */
export function describeCopyRecipes(result: CopyRecipesResult): string {
  const list = (names: string[]) => names.join(', ');
  const lines = [
    result.copied.length + result.guessed.length > 0
      ? `Copied the method and notes for ${result.copied.length + result.guessed.length} ${result.copied.length + result.guessed.length === 1 ? 'good' : 'goods'} into BakeDesk. The Docs were not changed.`
      : 'Nothing to copy: every good with a recipe Doc already has its method and notes in BakeDesk.',
    ...(result.guessed.length > 0 ? [`Check these in BakeDesk: their Doc had no Method heading, so numbered steps went to Method and other lines to Notes: ${list(result.guessed)}`] : []),
    ...(result.empty.length > 0 ? [`No steps or notes in the Doc: ${list(result.empty)}`] : []),
    ...(result.failed.length > 0 ? ['Not copied (run it again after fixing these):', ...result.failed] : []),
  ];
  return lines.join('\n');
}

/** The recipe Doc as HTML for the in-app preview. The app sanitizes it before showing it. */
export function recipePreview(payload: unknown, env: ShopEnv): RecipePreviewData {
  const { goodId } = parsePayload(goodsRecipePayload, payload);
  return { html: docHtml(env, goodId) };
}
