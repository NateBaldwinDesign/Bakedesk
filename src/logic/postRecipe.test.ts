import { describe, expect, it } from 'vitest';
import {
  ingredientText,
  isoDuration,
  postRecipePayload,
  readableMinutes,
  readRecipeCell,
  recipeFromGood,
  recipeGroupsFrom,
  recipeGroupsText,
  RECIPE_LIMITS,
  totalMinutes,
  type PostRecipe,
} from './postRecipe';

const RECIPE: PostRecipe = {
  name: 'Cherry pie',
  description: 'A lattice pie.',
  yield: '1 pie',
  prepMinutes: 30,
  cookMinutes: 50,
  ingredients: [{ heading: 'Crust', items: ['2 cups flour'] }],
  steps: [{ heading: '', items: ['Mix.', 'Bake.'] }],
  notes: ['Keeps 3 days.'],
};

describe('isoDuration and readableMinutes', () => {
  it('turns minutes into ISO 8601 durations and words', () => {
    expect([0, 45, 60, 90, 1440].map(isoDuration)).toEqual(['PT0M', 'PT45M', 'PT1H', 'PT1H30M', 'PT24H']);
    expect([0, 45, 60, 90].map(readableMinutes)).toEqual(['0 min', '45 min', '1 hr', '1 hr 30 min']);
  });

  it('adds prep and cook, or gives null when neither is set', () => {
    expect(totalMinutes({ prepMinutes: 30, cookMinutes: 50 })).toBe(80);
    expect(totalMinutes({ prepMinutes: null, cookMinutes: 50 })).toBe(50);
    expect(totalMinutes({ prepMinutes: null, cookMinutes: null })).toBeNull();
  });
});

describe('recipe groups as box text', () => {
  it('reads one item per line, with "## " starting a group, and writes it back the same way', () => {
    const text = '2 eggs\n\n## For the crust\n2 cups flour\n1 cup butter\n## Empty';
    const groups = recipeGroupsFrom(text);
    expect(groups).toEqual([
      { heading: '', items: ['2 eggs'] },
      { heading: 'For the crust', items: ['2 cups flour', '1 cup butter'] },
    ]);
    expect(recipeGroupsFrom(recipeGroupsText(groups))).toEqual(groups);
  });
});

describe('postRecipePayload', () => {
  it('keeps a good recipe, trimming words and dropping empty headings', () => {
    const parsed = postRecipePayload.parse({ ...RECIPE, name: '  Cherry pie ', steps: [{ heading: 'Nothing', items: [] }, ...RECIPE.steps] });
    expect(parsed).toEqual(RECIPE);
  });

  it('fills blanks for parts left out', () => {
    expect(postRecipePayload.parse({ name: 'Pie', ingredients: RECIPE.ingredients, steps: RECIPE.steps })).toMatchObject({
      description: '',
      yield: '',
      prepMinutes: null,
      cookMinutes: null,
      notes: [],
    });
  });

  it('refuses a card with no name, no ingredients, no steps, odd minutes or too much', () => {
    const problem = (recipe: object) => postRecipePayload.safeParse(recipe).error?.issues[0]?.message;
    expect(problem({ ...RECIPE, name: ' ' })).toBe('Give the recipe a name.');
    expect(problem({ ...RECIPE, ingredients: [] })).toBe('Add at least one ingredient to the recipe.');
    expect(problem({ ...RECIPE, steps: [{ heading: 'x', items: [] }] })).toBe('Add at least one step to the recipe.');
    expect(problem({ ...RECIPE, prepMinutes: 2.5 })).toBe('Use whole minutes.');
    expect(problem({ ...RECIPE, cookMinutes: -1 })).toBe('Use 0 minutes or more.');
    expect(problem({ ...RECIPE, cookMinutes: RECIPE_LIMITS.minutes + 1 })).toBe('Keep each time under a week.');
    expect(problem({ ...RECIPE, prepMinutes: '30' })).toBeDefined();
    expect(problem({ ...RECIPE, steps: [{ heading: '', items: ['x'.repeat(RECIPE_LIMITS.step + 1)] }] })).toMatch(/each step/);
    expect(problem({ ...RECIPE, ingredients: [{ heading: '', items: Array.from({ length: RECIPE_LIMITS.ingredients + 1 }, () => 'salt') }] })).toMatch(/up to 100 ingredients/);
    expect(problem({ ...RECIPE, notes: Array.from({ length: RECIPE_LIMITS.notes + 1 }, () => 'note') })).toMatch(/up to 20 notes/);
    const long = Array.from({ length: 30 }, () => 'y'.repeat(900));
    expect(problem({ ...RECIPE, steps: [{ heading: '', items: long }] })).toMatch(/too long to save/);
  });
});

describe('readRecipeCell', () => {
  it('reads a saved card, and treats a blank or broken cell as no recipe', () => {
    expect(readRecipeCell(JSON.stringify(RECIPE))).toEqual(RECIPE);
    expect(readRecipeCell('')).toBeNull();
    expect(readRecipeCell('{oops')).toBeNull();
    expect(readRecipeCell('{"name":"x"}')).toBeNull();
  });
});

describe('recipeFromGood', () => {
  it("copies a good's words, yield, ingredient rows, method and notes into a card", () => {
    const recipe = recipeFromGood({
      name: 'Sourdough',
      description: 'Our country loaf.',
      yieldQty: 2,
      yieldUnit: 'loaves',
      method: 'Mix.\n## Bake\nBake 45 minutes.',
      notes: 'Use a Dutch oven.\n\nFeed the starter first.',
      ingredients: [
        { ingredient: 'flour', qty: 1.5, unit: 'kg', note: 'bread flour' },
        { ingredient: 'salt', qty: null, unit: '', note: '' },
      ],
    });
    expect(recipe).toEqual({
      name: 'Sourdough',
      description: 'Our country loaf.',
      yield: '2 loaves',
      prepMinutes: null,
      cookMinutes: null,
      ingredients: [{ heading: '', items: ['1.5 kg flour, bread flour', 'salt'] }],
      steps: [
        { heading: '', items: ['Mix.'] },
        { heading: 'Bake', items: ['Bake 45 minutes.'] },
      ],
      notes: ['Use a Dutch oven.', 'Feed the starter first.'],
    });
  });

  it('shortens anything longer than a card allows, so it can be saved', () => {
    const recipe = recipeFromGood({
      name: 'n'.repeat(400),
      description: '',
      yieldQty: null,
      yieldUnit: '',
      method: Array.from({ length: 80 }, (_, i) => `Step ${i}`).join('\n'),
      notes: '',
      ingredients: Array.from({ length: 120 }, () => ({ ingredient: 'sugar', qty: 1, unit: 'cup', note: '' })),
    });
    expect(recipe.name).toHaveLength(RECIPE_LIMITS.name);
    expect(recipe.yield).toBe('');
    expect(recipe.ingredients[0]?.items).toHaveLength(RECIPE_LIMITS.ingredients);
    expect(recipe.steps[0]?.items).toHaveLength(RECIPE_LIMITS.steps);
    expect(postRecipePayload.safeParse(recipe).success).toBe(true);
  });

  it('writes an ingredient row as one line', () => {
    expect(ingredientText({ ingredient: 'butter', qty: 0.5, unit: 'cup', note: 'cold' })).toBe('0.5 cup butter, cold');
  });
});
