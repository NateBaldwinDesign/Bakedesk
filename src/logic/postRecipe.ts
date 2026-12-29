/**
 * A post's recipe card (BLOG-24, D-250): one recipe a blog post can carry, shown at the end of the post with Jump to
 * recipe and Print recipe, and described to search engines as a schema.org Recipe. Shared by the blog admin, the shop
 * script and the blog build. Start from a recipe copies a good's recipe in; after that the card is the post's own.
 */
import { z } from 'zod';
import { formatQty, methodText, parseMethod, type RecipeLine } from './recipe';

/** Limits that keep a recipe card inside one Sheet cell (50,000 characters) for the backup. */
export const RECIPE_LIMITS = {
  name: 150,
  description: 300,
  yield: 80,
  /** A week, in minutes: more than any bake or rise needs. */
  minutes: 10_080,
  groups: 20,
  heading: 100,
  ingredients: 100,
  ingredient: 300,
  steps: 60,
  step: 1000,
  notes: 20,
  note: 500,
  /** The whole card as saved. */
  saved: 20_000,
} as const;

/** A list under an optional heading, like "For the crust". The steps keep counting on from one group to the next. */
export const recipeGroupSchema = z.object({ heading: z.string(), items: z.array(z.string()) });
export type RecipeGroup = z.infer<typeof recipeGroupSchema>;

export const postRecipeSchema = z.object({
  name: z.string(),
  description: z.string(),
  /** What it makes, in the baker's words: "1 loaf", "12 cookies". */
  yield: z.string(),
  prepMinutes: z.number().int().nonnegative().nullable(),
  cookMinutes: z.number().int().nonnegative().nullable(),
  ingredients: z.array(recipeGroupSchema),
  steps: z.array(recipeGroupSchema),
  notes: z.array(z.string()),
});
export type PostRecipe = z.infer<typeof postRecipeSchema>;

const countItems = (groups: readonly RecipeGroup[]) => groups.reduce((total, group) => total + group.items.length, 0);

const groupsField = (what: string, itemMax: number) =>
  z
    .array(
      z.object({
        heading: z.string().trim().max(RECIPE_LIMITS.heading, `Keep each heading under ${RECIPE_LIMITS.heading} characters.`).default(''),
        items: z.array(z.string().trim().min(1).max(itemMax, `Keep each ${what} under ${itemMax} characters.`)),
      }),
    )
    .max(RECIPE_LIMITS.groups, `Use up to ${RECIPE_LIMITS.groups} headings.`);

const minutesField = z
  .number()
  .int('Use whole minutes.')
  .min(0, 'Use 0 minutes or more.')
  .max(RECIPE_LIMITS.minutes, 'Keep each time under a week.')
  .nullable()
  .default(null);

/**
 * A recipe card as the admin sends it. The shop script checks every part again: words, counts, whole minutes, and
 * at least one ingredient and one step.
 */
export const postRecipePayload = z
  .object({
    name: z.string().trim().min(1, 'Give the recipe a name.').max(RECIPE_LIMITS.name, `Keep the recipe name under ${RECIPE_LIMITS.name} characters.`),
    description: z.string().trim().max(RECIPE_LIMITS.description, `Keep the recipe description under ${RECIPE_LIMITS.description} characters.`).default(''),
    yield: z.string().trim().max(RECIPE_LIMITS.yield, `Keep what it makes under ${RECIPE_LIMITS.yield} characters.`).default(''),
    prepMinutes: minutesField,
    cookMinutes: minutesField,
    ingredients: groupsField('ingredient', RECIPE_LIMITS.ingredient),
    steps: groupsField('step', RECIPE_LIMITS.step),
    notes: z
      .array(z.string().trim().min(1).max(RECIPE_LIMITS.note, `Keep each note under ${RECIPE_LIMITS.note} characters.`))
      .max(RECIPE_LIMITS.notes, `Use up to ${RECIPE_LIMITS.notes} notes.`)
      .default([]),
  })
  .transform((recipe): PostRecipe => ({
    ...recipe,
    // A heading with nothing under it says nothing to a reader.
    ingredients: recipe.ingredients.filter((group) => group.items.length > 0),
    steps: recipe.steps.filter((group) => group.items.length > 0),
  }))
  .superRefine((recipe, context) => {
    const ingredients = countItems(recipe.ingredients);
    const steps = countItems(recipe.steps);
    if (ingredients === 0) context.addIssue({ code: 'custom', path: ['ingredients'], message: 'Add at least one ingredient to the recipe.' });
    if (ingredients > RECIPE_LIMITS.ingredients) context.addIssue({ code: 'custom', path: ['ingredients'], message: `Use up to ${RECIPE_LIMITS.ingredients} ingredients.` });
    if (steps === 0) context.addIssue({ code: 'custom', path: ['steps'], message: 'Add at least one step to the recipe.' });
    if (steps > RECIPE_LIMITS.steps) context.addIssue({ code: 'custom', path: ['steps'], message: `Use up to ${RECIPE_LIMITS.steps} steps.` });
    if (JSON.stringify(recipe).length > RECIPE_LIMITS.saved) context.addIssue({ code: 'custom', message: 'This recipe is too long to save. Shorten the steps or notes.' });
  });

/** The saved cell, or null when it's blank or can't be read, so a mistyped cell never hides the post. */
export function readRecipeCell(cell: string): PostRecipe | null {
  const text = cell.trim();
  if (text === '') return null;
  try {
    return postRecipeSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** A box of lines as groups: one item per line, and a line starting with "## " starts a group with that heading. */
export const recipeGroupsFrom = (text: string): RecipeGroup[] =>
  parseMethod(text)
    .map((section) => ({ heading: section.heading, items: section.steps }))
    .filter((group) => group.items.length > 0);

/** Groups written back as box text, the way `recipeGroupsFrom` reads them. */
export const recipeGroupsText = (groups: readonly RecipeGroup[]) => methodText(groups.map((group) => ({ heading: group.heading, steps: group.items })));

/** Every item, in order, without the headings. */
export const recipeItems = (groups: readonly RecipeGroup[]) => groups.flatMap((group) => group.items);

/** A minute count as an ISO 8601 duration for search engines: 90 → `PT1H30M`, 0 → `PT0M`. */
export function isoDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `PT${hours ? `${hours}H` : ''}${rest || !hours ? `${rest}M` : ''}`;
}

/** A minute count for reading on the card: 90 → "1 hr 30 min", 45 → "45 min", 120 → "2 hr". */
export function readableMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} hr` : '', rest || !hours ? `${rest} min` : ''].filter(Boolean).join(' ');
}

/** Prep plus cook, or null when neither is given. */
export const totalMinutes = (recipe: Pick<PostRecipe, 'prepMinutes' | 'cookMinutes'>) =>
  recipe.prepMinutes === null && recipe.cookMinutes === null ? null : (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0);

/** One ingredient row as a line to read: "2 cups flour, sifted". */
export function ingredientText(line: RecipeLine): string {
  const amount = [formatQty(line.qty), line.unit.trim(), line.ingredient.trim()].filter(Boolean).join(' ');
  return line.note.trim() ? `${amount}, ${line.note.trim()}` : amount;
}

const clip = (text: string, max: number) => (text.length <= max ? text : text.slice(0, max).trimEnd());
const clipGroups = (groups: RecipeGroup[], itemMax: number, countMax: number): RecipeGroup[] => {
  let left = countMax;
  return groups
    .slice(0, RECIPE_LIMITS.groups)
    .map((group) => {
      const items = group.items.slice(0, Math.max(left, 0)).map((item) => clip(item, itemMax));
      left -= items.length;
      return { heading: clip(group.heading, RECIPE_LIMITS.heading), items };
    })
    .filter((group) => group.items.length > 0);
};

/** What Start from a recipe needs from a good: its words, what it makes, its method and notes, and its ingredient rows. */
export interface GoodRecipe {
  name: string;
  description: string;
  yieldQty: number | null;
  yieldUnit: string;
  method: string;
  notes: string;
  ingredients: RecipeLine[];
}

/**
 * A good's recipe as a recipe card to start from (BLOG-24). It's a copy: the baker changes it freely on the post and
 * the good's own recipe never changes. Anything longer than a card allows is shortened to fit.
 */
export function recipeFromGood(good: GoodRecipe): PostRecipe {
  return {
    name: clip(good.name.trim(), RECIPE_LIMITS.name),
    description: clip(good.description.trim(), RECIPE_LIMITS.description),
    yield: clip([formatQty(good.yieldQty), good.yieldUnit.trim()].filter(Boolean).join(' '), RECIPE_LIMITS.yield),
    prepMinutes: null,
    cookMinutes: null,
    ingredients: clipGroups([{ heading: '', items: good.ingredients.map(ingredientText).filter(Boolean) }], RECIPE_LIMITS.ingredient, RECIPE_LIMITS.ingredients),
    steps: clipGroups(recipeGroupsFrom(good.method), RECIPE_LIMITS.step, RECIPE_LIMITS.steps),
    notes: good.notes
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, RECIPE_LIMITS.notes)
      .map((note) => clip(note, RECIPE_LIMITS.note)),
  };
}
