/** Reviewed image imports only; ordinary recipe editing continues to accept the baker's own units. */
import { z } from 'zod';
import { goodsSaveIngredientsPayload, goodsSavePayload } from './goodsContracts';
import type { RecipeDocContent } from './recipe';

const UNITS = ['g', 'kg', 'cup', 'tablespoon', 'teaspoon', 'ml', 'l', 'oz', 'fl oz', 'lb', 'piece', 'pinch', 'box', 'package', 'stick', ''] as const;
const aliases = new Map<string, string>([
  ...UNITS.map((unit): [string, string] => [unit, unit]),
  ['gram', 'g'], ['grams', 'g'], ['kilogram', 'kg'], ['kilograms', 'kg'],
  ['c', 'cup'], ['cp', 'cup'], ['cups', 'cup'], ['tbsp', 'tablespoon'], ['tablespoons', 'tablespoon'],
  ['tsp', 'teaspoon'], ['teaspoons', 'teaspoon'], ['milliliter', 'ml'], ['milliliters', 'ml'],
  ['liter', 'l'], ['liters', 'l'], ['ounce', 'oz'], ['ounces', 'oz'], ['fluid ounces', 'fl oz'],
  ['pound', 'lb'], ['pounds', 'lb'], ['pieces', 'piece'], ['pinches', 'pinch'],
  ['boxes', 'box'], ['packages', 'package'], ['sticks', 'stick'],
]);

export function normalizeRecipeUnit(input: string): string {
  const raw = input.trim().replace(/\./g, '').replace(/\s+/g, ' ');
  if (raw === 'T') return 'tablespoon';
  if (raw === 't') return 'teaspoon';
  const unit = aliases.get(raw.toLowerCase());
  if (unit === undefined) throw new Error(`Review the measurement "${input}"; it has no agreed standard unit.`);
  return unit;
}

const fractions: Record<string, string> = {
  '¼': '1/4', '½': '1/2', '¾': '3/4', '⅐': '1/7', '⅑': '1/9', '⅒': '1/10',
  '⅓': '1/3', '⅔': '2/3', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5',
  '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
};

/** Ranges remain unknown; the review and Doc must retain the original text. */
export function parseRecipeQuantity(input: string): number | null {
  const text = input.replace(/[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (char) => ` ${fractions[char]}`).trim();
  if (text === '') return null;
  const range = text.split(/\s+to\s+|\s*[-–—]\s*/);
  if (range.length === 2 && range.every((part) => part.trim() !== '')) {
    for (const part of range) parseRecipeQuantity(part);
    return null;
  }
  const fraction = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(text);
  const number = fraction
    ? Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3])
    : /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : NaN;
  if (!Number.isFinite(number) || number < 0 || number > 1_000_000) throw new Error(`Review the amount "${input}"; use a number or an agreed fraction.`);
  return number;
}

const sourceText = z.string().trim().min(1).max(2000);
const paragraph = z.string().trim().min(1).max(4000);
const key = z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/, 'Use a short lowercase import key with letters, numbers and hyphens.');
const ingredient = goodsSaveIngredientsPayload.shape.ingredients.element.extend({
  unit: z.enum(UNITS),
  source: sourceText,
}).strict();

export const recipeCandidateSchema = z.object({
  key,
  approved: z.boolean(),
  name: goodsSavePayload.shape.good.shape.name,
  sources: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
  attribution: z.string().trim().max(1000),
  yieldQty: goodsSaveIngredientsPayload.shape.yieldQty,
  yieldUnit: goodsSaveIngredientsPayload.shape.yieldUnit,
  yieldText: z.string().trim().max(1000),
  ingredients: z.array(ingredient).min(1).max(60),
  method: z.array(z.object({ heading: z.string().trim().min(1).max(120), steps: z.array(paragraph).min(1).max(100) }).strict()).max(20),
  notes: z.array(paragraph).max(100),
  acceptedGaps: z.array(paragraph).max(30),
}).strict();

const reviewedRecipeSchema = recipeCandidateSchema.extend({ approved: z.literal(true) }).superRefine((recipe, ctx) => {
  if (JSON.stringify(recipe).length > 80_000) ctx.addIssue({ code: 'custom', message: 'Split this recipe review; keep each recipe under 80,000 characters.' });
  if (recipe.method.length === 0 && recipe.acceptedGaps.length === 0) {
    ctx.addIssue({ code: 'custom', message: 'Include the method, or explicitly record the missing method as an accepted gap.' });
  }
});

export const recipeCandidateBatchSchema = z.object({
  version: z.literal(1),
  batchId: key,
  publish: z.boolean().optional(),
  recipes: z.array(recipeCandidateSchema).min(1).max(10),
}).strict();

export const recipeImportBatchSchema = recipeCandidateBatchSchema.extend({
  recipes: z.array(reviewedRecipeSchema).min(1).max(10),
}).superRefine((batch, ctx) => {
  const names = batch.recipes.map((recipe) => recipe.name.toLowerCase());
  const keys = batch.recipes.map((recipe) => recipe.key);
  if (new Set(names).size !== names.length || new Set(keys).size !== keys.length) {
    ctx.addIssue({ code: 'custom', message: 'A recipe name or import key appears twice in this batch.' });
  }
  if (JSON.stringify(batch).length > 300_000) ctx.addIssue({ code: 'custom', message: 'Split this batch; keep it under 300,000 characters.' });
});

export const recipeImportSheetIdSchema = z.string().trim().min(1).max(200)
  .regex(/^[A-Za-z0-9_-]+$/, 'Use the spreadsheet ID from its Google Sheets address.');

const recoveryFields = {
  expectedSheetId: recipeImportSheetIdSchema,
  batch: recipeImportBatchSchema,
  records: z.array(z.object({
    key,
    goodId: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
    docId: z.string().regex(/^[A-Za-z0-9_-]{0,200}$/),
  }).strict()).min(1).max(10),
};

export const recipeImportRequestSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('preview'), expectedSheetId: recipeImportSheetIdSchema.optional(), batch: recipeImportBatchSchema }).strict(),
  z.object({ mode: z.literal('apply'), expectedSheetId: recipeImportSheetIdSchema, batch: recipeImportBatchSchema }).strict(),
  z.object({ mode: z.literal('recover-preview'), ...recoveryFields }).strict(),
  z.object({ mode: z.literal('recover-apply'), ...recoveryFields }).strict(),
]).superRefine((request, ctx) => {
  if (!('records' in request)) return;
  const keys = request.records.map((record) => record.key);
  const goods = request.records.map((record) => record.goodId);
  const docs = request.records.map((record) => record.docId).filter(Boolean);
  if (new Set(keys).size !== keys.length || new Set(goods).size !== goods.length || new Set(docs).size !== docs.length
    || keys.length !== request.batch.recipes.length || request.batch.recipes.some((recipe) => !keys.includes(recipe.key))) {
    ctx.addIssue({ code: 'custom', message: 'Recovery must identify each reviewed recipe and its existing Good exactly once, without shared Docs.' });
  }
});
export type ReviewedRecipe = z.infer<typeof reviewedRecipeSchema>;
export type RecipeImportBatch = z.infer<typeof recipeImportBatchSchema>;
export type RecipeRecoveryRequest = Extract<z.infer<typeof recipeImportRequestSchema>, { mode: 'recover-preview' | 'recover-apply' }>;

export const recipeImportMarker = (batchId: string, recipeKey: string) => `[recipe-import:${batchId}:${recipeKey}]`;

export function importedRecipeContent(recipe: ReviewedRecipe): RecipeDocContent {
  return {
    method: recipe.method,
    notes: [
      ...recipe.notes,
      ...recipe.acceptedGaps.map((gap) => `Accepted gap: ${gap}`),
      `Source files: ${recipe.sources.join(', ')}`,
      ...(recipe.attribution ? [`Attribution: ${recipe.attribution}`] : []),
      ...(recipe.yieldText ? [`Printed yield: ${recipe.yieldText}`] : []),
      'Original ingredient readings (source reference, not a second ingredient list):',
      ...recipe.ingredients.map((line) => line.source),
    ],
  };
}
