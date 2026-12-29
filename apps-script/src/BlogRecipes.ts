/**
 * Start from a recipe (BLOG-24, D-250): the blog admin reads the goods that have a recipe, and a copy of one as a
 * recipe card. Words only, read-only, admin-only: the good's own recipe never changes, and only what the baker puts on
 * the post ever becomes public.
 */
import { blogRecipeFromGoodPayload, type BlogRecipeSources } from '../../src/logic/blogContracts';
import { recipeFromGood, type PostRecipe } from '../../src/logic/postRecipe';
import { recipeFromDocHtml } from '../../src/logic/recipe';
import { ShopError, type ShopEnv } from './Env';
import { readGoods, readIngredients } from './Goods';
import { docHtml } from './Recipes';
import { parsePayload } from './Table';

/** Words saved with the apostrophe that stops formulas, without it. */
const plain = (text: string) => text.trim().replace(/^'(?=[=+\-@])/, '');

/** Every good (not a box or add-on) with ingredient rows, a method, notes or a recipe Doc, by name. */
export function recipeSources(env: ShopEnv): BlogRecipeSources {
  const withLines = new Set(readIngredients(env, 'blog.recipeSources').map((line) => line.goodId));
  const goods = readGoods(env, 'blog.recipeSources')
    .rows.filter((good) => good.kind === 'good')
    .filter((good) => withLines.has(good.goodId) || Boolean(good.recipeMethod) || Boolean(good.recipeNotes) || good.recipeDocId !== '')
    .map((good) => ({ goodId: good.goodId, name: plain(good.name) || good.goodId }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return { goods };
}

/**
 * A copy of one good's recipe as a recipe card. The method and notes come from BakeDesk (FB-11); an older good whose
 * steps are still only in its recipe Doc gets them read from the Doc as words, or none when the Doc can't be read.
 */
export function recipeFromGoodAction(payload: unknown, env: ShopEnv): { recipe: PostRecipe } {
  const { goodId } = parsePayload(blogRecipeFromGoodPayload, payload);
  const good = readGoods(env, 'blog.recipeFromGood').rows.find((row) => row.goodId === goodId && row.kind === 'good');
  if (!good) throw new ShopError('NOT_FOUND', 'That good isn’t in your shop anymore. Pick another one.');
  let method = good.recipeMethod ?? '';
  let notes = good.recipeNotes ?? '';
  if (method === '' && notes === '' && good.recipeDocId !== '') {
    try {
      ({ method, notes } = recipeFromDocHtml(docHtml(env, goodId)));
    } catch {
      // The Doc was moved or can't be read: start from the ingredients alone.
    }
  }
  const ingredients = readIngredients(env, 'blog.recipeFromGood')
    .filter((line) => line.goodId === goodId)
    .map((line) => ({ ingredient: plain(line.ingredient), qty: line.qty, unit: plain(line.unit), note: plain(line.note) }));
  return {
    recipe: recipeFromGood({
      name: plain(good.name),
      description: plain(good.description),
      yieldQty: good.yieldQty,
      yieldUnit: plain(good.yieldUnit),
      method,
      notes,
      ingredients,
    }),
  };
}
