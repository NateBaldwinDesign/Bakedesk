/**
 * A blog post's recipe card comes from a good (RECIPE-LINK-01, D-252): the post links the good, and the card is built
 * from the good's recipe each time the public copy is written. Only words a reader should see go into the card: the
 * name, description, yield, prep and bake times, ingredient rows, method and notes, and the good's main photo (the
 * same public photo the shop shows). Never costs, private notes or Docs.
 */
import type { BlogRecipeGoods } from '../../src/logic/blogContracts';
import type { GoodRecord } from '../../src/logic/goodsContracts';
import { photosOf, photoUrlSchema } from '../../src/logic/goodPhotos';
import { recipeCardFromGood, type PostRecipe } from '../../src/logic/postRecipe';
import type { ShopEnv } from './Env';
import { readGoods, readIngredients } from './Goods';

/** Words saved with the apostrophe that stops formulas, without it. */
const plain = (text: string) => text.trim().replace(/^'(?=[=+\-@])/, '');

/** The good's first photo, as the storefront shows it; blank when it has none or the link isn't a safe https one. */
const mainPhotoUrl = (good: GoodRecord) => photoUrlSchema.safeParse(photosOf(good)[0]?.url ?? '').data ?? '';

const stepsInDoc = (good: GoodRecord) => good.recipeDocId !== '' && !(good.recipeMethod ?? '') && !(good.recipeNotes ?? '');

/** The goods a post can link (not boxes or add-ons), each with what its card would be, read once. */
function recipeGoods(env: ShopEnv, action: string) {
  const lines = readIngredients(env, action);
  return readGoods(env, action)
    .rows.filter((good) => good.kind === 'good')
    .map((good) => {
      const ingredients = lines
        .filter((line) => line.goodId === good.goodId)
        .map((line) => ({ ingredient: plain(line.ingredient), qty: line.qty, unit: plain(line.unit), note: plain(line.note) }));
      const card = recipeCardFromGood({
        name: plain(good.name),
        description: plain(good.description),
        yieldQty: good.yieldQty,
        yieldUnit: plain(good.yieldUnit),
        prepMinutes: good.prepMinutes ?? null,
        bakeMinutes: good.bakeMinutes ?? null,
        method: good.recipeMethod ?? '',
        notes: good.recipeNotes ?? '',
        ingredients,
        imageUrl: mainPhotoUrl(good),
      });
      return { good, hasRecipe: ingredients.length > 0 || Boolean(good.recipeMethod) || Boolean(good.recipeNotes) || good.recipeDocId !== '', card };
    });
}

/** Every linkable good's card by good ID, read once; null for a good that's gone or has no card yet. */
export function recipeCards(env: ShopEnv, action: string): (goodId: string) => PostRecipe | null {
  let cards: Map<string, PostRecipe | null> | undefined;
  return (goodId) => {
    cards ??= new Map(recipeGoods(env, action).map(({ good, card }) => [good.goodId, card]));
    return cards.get(goodId) ?? null;
  };
}

/** `blog.recipeGoods`: the goods with any recipe, by name, with the card a post would show. Read-only, admin-only. */
export function listRecipeGoods(env: ShopEnv): BlogRecipeGoods {
  const goods = recipeGoods(env, 'blog.recipeGoods')
    .filter(({ hasRecipe }) => hasRecipe)
    .map(({ good, card }) => ({ goodId: good.goodId, name: plain(good.name) || good.goodId, card, stepsInDoc: stepsInDoc(good) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return { goods };
}
