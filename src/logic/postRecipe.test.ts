import { describe, expect, it } from 'vitest';
import { ingredientText, isoDuration, readableMinutes, postRecipeSchema, recipeCardFromGood, recipeGroupsFrom, RECIPE_LIMITS, recipeMinutesSchema, totalMinutes, type GoodRecipe } from './postRecipe';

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

describe('recipe groups', () => {
  it('reads one item per line, with "## " starting a group, and leaves out empty groups', () => {
    expect(recipeGroupsFrom('2 eggs\n\n## For the crust\n2 cups flour\n1 cup butter\n## Empty')).toEqual([
      { heading: '', items: ['2 eggs'] },
      { heading: 'For the crust', items: ['2 cups flour', '1 cup butter'] },
    ]);
  });
});

const SOURDOUGH: GoodRecipe = {
  name: 'Sourdough',
  description: 'Our country loaf.',
  yieldQty: 2,
  yieldUnit: 'loaves',
  prepMinutes: 30,
  bakeMinutes: 45,
  method: 'Mix.\n## Bake\nBake 45 minutes.',
  notes: 'Use a Dutch oven.\n\nFeed the starter first.',
  ingredients: [
    { ingredient: 'flour', qty: 1.5, unit: 'kg', note: 'bread flour' },
    { ingredient: 'salt', qty: null, unit: '', note: '' },
  ],
  imageUrl: 'https://lh3.googleusercontent.com/d/loaf',
};

describe('recipeCardFromGood', () => {
  it("builds a card from a good's words, yield, times, ingredient rows, method and notes", () => {
    expect(recipeCardFromGood(SOURDOUGH)).toEqual({
      name: 'Sourdough',
      description: 'Our country loaf.',
      yield: '2 loaves',
      prepMinutes: 30,
      cookMinutes: 45,
      ingredients: [{ heading: '', items: ['1.5 kg flour, bread flour', 'salt'] }],
      steps: [
        { heading: '', items: ['Mix.'] },
        { heading: 'Bake', items: ['Bake 45 minutes.'] },
      ],
      notes: ['Use a Dutch oven.', 'Feed the starter first.'],
      imageUrl: 'https://lh3.googleusercontent.com/d/loaf',
    });
  });

  it('shows the good’s photo only from a safe https link (RECIPE-PHOTO-01)', () => {
    for (const imageUrl of ['', 'http://example.com/a.jpg', 'javascript:alert(1)', 'https://a b']) {
      expect(recipeCardFromGood({ ...SOURDOUGH, imageUrl })?.imageUrl).toBe('');
    }
  });

  it('reads an older card without a photo as having none', () => {
    const older: Record<string, unknown> = { ...recipeCardFromGood(SOURDOUGH)! };
    delete older.imageUrl;
    expect(postRecipeSchema.parse(older).imageUrl).toBe('');
  });

  it('gives no card until the good has both ingredients and steps', () => {
    expect(recipeCardFromGood({ ...SOURDOUGH, ingredients: [] })).toBeNull();
    expect(recipeCardFromGood({ ...SOURDOUGH, method: '## Only a heading' })).toBeNull();
  });

  it('leaves out times it can’t use', () => {
    expect(recipeCardFromGood({ ...SOURDOUGH, prepMinutes: null, bakeMinutes: 2.5 })).toMatchObject({ prepMinutes: null, cookMinutes: null });
  });

  it('shortens anything longer than a card allows', () => {
    const recipe = recipeCardFromGood({
      ...SOURDOUGH,
      name: 'n'.repeat(400),
      yieldQty: null,
      yieldUnit: '',
      method: Array.from({ length: 80 }, (_, i) => `Step ${i}`).join('\n'),
      ingredients: Array.from({ length: 120 }, () => ({ ingredient: 'sugar', qty: 1, unit: 'cup', note: '' })),
    });
    expect(recipe?.name).toHaveLength(RECIPE_LIMITS.name);
    expect(recipe?.yield).toBe('');
    expect(recipe?.ingredients[0]?.items).toHaveLength(RECIPE_LIMITS.ingredients);
    expect(recipe?.steps[0]?.items).toHaveLength(RECIPE_LIMITS.steps);
  });

  it('writes an ingredient row as one line', () => {
    expect(ingredientText({ ingredient: 'butter', qty: 0.5, unit: 'cup', note: 'cold' })).toBe('0.5 cup butter, cold');
  });
});

describe('recipeMinutesSchema', () => {
  it('takes whole minutes up to a week, or null', () => {
    const problem = (value: unknown) => recipeMinutesSchema.safeParse(value).error?.issues[0]?.message;
    expect(recipeMinutesSchema.parse(90)).toBe(90);
    expect(recipeMinutesSchema.parse(null)).toBeNull();
    expect(problem(2.5)).toBe('Use whole minutes.');
    expect(problem(-1)).toBe('Use 0 minutes or more.');
    expect(problem(RECIPE_LIMITS.minutes + 1)).toBe('Keep each time under a week.');
  });
});
