import { describe, expect, it } from 'vitest';
import { recipeBatchFixture } from '../../tests/fixtures/recipeImport';
import { normalizeRecipeUnit, parseRecipeQuantity, recipeImportBatchSchema, recipeImportRequestSchema } from './recipeImport';

describe('recipe image measurements', () => {
  it('standardizes known aliases without mixing teaspoons, tablespoons or ounces', () => {
    for (const alias of ['c', 'c.', 'cp', 'cups', ' CUP ']) expect(normalizeRecipeUnit(alias)).toBe('cup');
    expect(normalizeRecipeUnit('Tbsp.')).toBe('tablespoon');
    expect(normalizeRecipeUnit('tsp')).toBe('teaspoon');
    expect(normalizeRecipeUnit('T')).toBe('tablespoon');
    expect(normalizeRecipeUnit('t')).toBe('teaspoon');
    expect(normalizeRecipeUnit('grams')).toBe('g');
    expect(normalizeRecipeUnit('oz')).toBe('oz');
    expect(normalizeRecipeUnit('fl. oz.')).toBe('fl oz');
    expect(() => normalizeRecipeUnit('cup cup')).toThrow(/review/i);
    expect(() => normalizeRecipeUnit('scoop')).toThrow(/review/i);
  });

  it('reads fractions without guessing ranges or rounding their precision', () => {
    expect(parseRecipeQuantity('2 3/4')).toBe(2.75);
    expect(parseRecipeQuantity('1½')).toBe(1.5);
    expect(parseRecipeQuantity('⅛')).toBe(0.125);
    expect(parseRecipeQuantity('1/3')).toBe(1 / 3);
    expect(parseRecipeQuantity(' 1.5 ')).toBe(1.5);
    expect(parseRecipeQuantity('1/2 to 3/4')).toBeNull();
    expect(parseRecipeQuantity('1 1/2 to 2 1/2')).toBeNull();
    expect(parseRecipeQuantity('16–18')).toBeNull();
    expect(parseRecipeQuantity('')).toBeNull();
    for (const bad of ['1/0', '1/0 to 2', '-1', 'Infinity', '1 cup', '1/2/3', '1e999']) {
      expect(() => parseRecipeQuantity(bad)).toThrow();
    }
  });
});

describe('reviewed recipe batches', () => {
  it('requires an explicit boolean publication choice and keeps the default private', () => {
    const batch = recipeBatchFixture();
    expect(recipeImportBatchSchema.parse(batch).publish).not.toBe(true);
    expect(recipeImportBatchSchema.parse({ ...batch, publish: true }).publish).toBe(true);
    expect(recipeImportBatchSchema.safeParse({ ...batch, publish: 'yes' }).success).toBe(false);
  });

  it('keeps printed amounts, alternate measures and section lines without combining them', () => {
    const batch = recipeBatchFixture();
    batch.recipes[0]!.ingredients.push({ ...batch.recipes[0]!.ingredients[0]!, note: 'Filling; melted', qty: 30 });
    const parsed = recipeImportBatchSchema.parse(batch);
    expect(parsed.recipes[0]?.ingredients.map((line) => [line.qty, line.unit])).toEqual([[113, 'g'], [30, 'g']]);
    expect(parsed.recipes[0]?.ingredients[0]?.note).toContain('1/2 cup');
  });

  it('requires explicit approval, canonical units and existing field limits', () => {
    const batch = recipeBatchFixture();
    expect(recipeImportBatchSchema.safeParse({ ...batch, recipes: [{ ...batch.recipes[0], approved: false }] }).success).toBe(false);
    for (const changes of [{ unit: 'cups' }, { qty: Infinity }, { qty: -1 }, { note: 'x'.repeat(201) }]) {
      const recipe = batch.recipes[0]!;
      expect(recipeImportBatchSchema.safeParse({
        ...batch, recipes: [{ ...recipe, ingredients: [{ ...recipe.ingredients[0], ...changes }] }],
      }).success).toBe(false);
    }
    expect(recipeImportBatchSchema.safeParse({ ...batch, recipes: [{ ...batch.recipes[0], name: 'x'.repeat(81) }] }).success).toBe(false);
    expect(recipeImportBatchSchema.safeParse({ ...batch, recipes: [{ ...batch.recipes[0], status: 'Active' }] }).success).toBe(false);
    expect(recipeImportBatchSchema.safeParse({ ...batch, recipes: [...batch.recipes, { ...batch.recipes[0], key: 'another' }] }).success).toBe(false);
  });

  it('supports unknown quantities and yield without inventing values, and guards apply mode', () => {
    const batch = recipeBatchFixture();
    const recipe = batch.recipes[0]!;
    const parsed = recipeImportBatchSchema.parse({
      ...batch, recipes: [{ ...recipe, yieldQty: null, yieldText: '16–18 cookies', ingredients: [{ ...recipe.ingredients[0], qty: null }] }],
    });
    expect(parsed.recipes[0]?.yieldQty).toBeNull();
    expect(parsed.recipes[0]?.ingredients[0]?.qty).toBeNull();
    expect(recipeImportRequestSchema.safeParse({ mode: 'preview', batch }).success).toBe(true);
    expect(recipeImportRequestSchema.safeParse({ mode: 'apply', batch }).success).toBe(false);
  });
});
