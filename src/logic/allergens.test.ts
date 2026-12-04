import { describe, expect, it } from 'vitest';
import { combineAllergens, detectAllergens, formatDetected, mergeAllergens } from './allergens';

const found = (ingredients: string[]) => formatDetected(detectAllergens(ingredients));

describe('detectAllergens', () => {
  it('finds the major allergens from everyday baking ingredients', () => {
    expect(found(['All-purpose flour', 'Unsalted butter', 'Large eggs', 'Sugar', 'Vanilla'])).toBe('Wheat, Milk, Eggs');
    expect(found(['Peanut butter', 'Tahini', 'Soy sauce', 'Anchovies', 'Shrimp'])).toBe('Peanuts, Soy, Sesame, Fish, Shellfish');
  });

  it('names the tree nuts it finds', () => {
    expect(found(['Chopped pecans', 'Almond flour', 'Walnuts'])).toBe('Tree nuts (pecans, almonds, walnuts)');
    expect(found(['Mixed nuts'])).toBe('Tree nuts');
  });

  it('skips look-alikes that are not allergens', () => {
    expect(found(['Nutmeg', 'Coconut', 'Butternut squash', 'Cream of tartar', 'Eggplant', 'Buckwheat', 'Cornstarch'])).toBe('');
    expect(found(['Rice flour', 'Coconut milk', 'Cocoa butter', 'Doughnut glaze'])).toBe('');
  });

  it('counts nut milks and butters as nuts, not milk', () => {
    expect(found(['Almond milk', 'Cashew butter'])).toBe('Tree nuts (almonds, cashews)');
  });

  it('respects "free" and "vegan" ingredients', () => {
    expect(found(['Gluten-free all-purpose flour', 'Dairy free butter', 'Vegan butter', 'Egg-free mayo'])).toBe('');
  });
});

describe('mergeAllergens', () => {
  it('adds what the recipe has without repeating what the baker typed', () => {
    expect(mergeAllergens('milk, Wheat', [], ['Flour', 'Butter', 'Eggs'])).toBe('Milk, Wheat, Eggs');
  });

  it('keeps anything else the baker typed', () => {
    expect(mergeAllergens('Made in a kitchen with peanuts', [], ['Butter'])).toBe('Made in a kitchen with peanuts, Milk');
  });

  it('joins typed and found tree nuts into one entry', () => {
    expect(mergeAllergens('Tree nuts (walnuts)', [], ['Pecans'])).toBe('Tree nuts (walnuts, pecans)');
    expect(mergeAllergens('nuts', [], ['Pecans'])).toBe('Tree nuts (pecans)');
  });

  it('takes out an allergen when its ingredient is removed', () => {
    expect(mergeAllergens('Wheat, Milk, Eggs', ['Flour', 'Butter', 'Eggs'], ['Flour', 'Eggs'])).toBe('Wheat, Eggs');
    expect(mergeAllergens('Tree nuts (pecans, almonds)', ['Pecans', 'Almonds'], ['Almonds'])).toBe('Tree nuts (almonds)');
  });

  it('drops "None" once something is found', () => {
    expect(mergeAllergens('None', [], ['Butter'])).toBe('Milk');
    expect(mergeAllergens('None', [], ['Sugar'])).toBe('None');
  });

  it('only adds when the old recipe is the same as the new one', () => {
    expect(mergeAllergens('Soy', ['Butter'], ['Butter'])).toBe('Soy, Milk');
  });
});

describe('combineAllergens', () => {
  it('combines several goods’ allergens without repeats', () => {
    expect(combineAllergens(['Wheat, Milk, Tree nuts (pecans)', 'wheat, Eggs, Tree nuts (almonds)', 'Contains coconut', ''])).toBe(
      'Wheat, Milk, Tree nuts (pecans, almonds), Eggs, Contains coconut',
    );
  });
});
