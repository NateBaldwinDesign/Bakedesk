/** The ingredient editor's values and how they become a `goods.saveIngredients` request. */
import type { GoodRecord, GoodsSaveIngredientsInput, Ingredient } from '../../logic/goodsContracts';

export interface IngredientValues {
  key: string;
  ingredient: string;
  qty: number | string;
  unit: string;
  note: string;
}

export interface RecipeFormValues {
  yieldQty: number | string;
  yieldUnit: string;
  /** Shown on blog recipe cards that link this good (RECIPE-LINK-01). Blank for none. */
  prepMinutes: number | string;
  bakeMinutes: number | string;
  ingredients: IngredientValues[];
}

let nextKey = 0;
export const newIngredient = (): IngredientValues => ({ key: `ingredient-${(nextKey += 1)}`, ingredient: '', qty: '', unit: '', note: '' });

export function recipeValues(good: GoodRecord, lines: Ingredient[]): RecipeFormValues {
  return {
    yieldQty: good.yieldQty ?? '',
    yieldUnit: good.yieldUnit,
    prepMinutes: good.prepMinutes ?? '',
    bakeMinutes: good.bakeMinutes ?? '',
    // A first blank line, so a new recipe opens ready to type.
    ingredients:
      lines.length === 0
        ? [newIngredient()]
        : lines.map((line) => ({ ...newIngredient(), ingredient: line.ingredient, qty: line.qty ?? '', unit: line.unit, note: line.note })),
  };
}

const numberOrNull = (value: number | string) => (typeof value === 'number' ? value : null);

export const recipeRules = {
  yieldQty: (value: number | string) => (typeof value === 'number' && value <= 0 ? 'The yield must be more than 0.' : null),
  ingredients: { ingredient: (value: string) => (value.trim() === '' ? 'Name each ingredient, or remove the line.' : null) },
};

export function toIngredientsPayload(values: RecipeFormValues, goodId: string): GoodsSaveIngredientsInput {
  return {
    goodId,
    yieldQty: numberOrNull(values.yieldQty),
    yieldUnit: values.yieldUnit.trim(),
    prepMinutes: numberOrNull(values.prepMinutes),
    bakeMinutes: numberOrNull(values.bakeMinutes),
    ingredients: values.ingredients.map((line) => ({
      ingredient: line.ingredient.trim(),
      qty: numberOrNull(line.qty),
      unit: line.unit.trim(),
      note: line.note.trim(),
    })),
  };
}
