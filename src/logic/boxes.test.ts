import { describe, expect, it } from 'vitest';
import { boxAllergens, boxContentsOf, boxFlavorIds, boxIngredientNames, startsLater } from './boxes';

const lines = [
  { boxId: 'box', lineNo: 2, goodId: 'snick', qty: 4 },
  { boxId: 'other', lineNo: 1, goodId: 'pecan', qty: 1 },
  { boxId: 'box', lineNo: 1, goodId: 'choc', qty: 4 },
];
const ingredients = [
  { goodId: 'choc', ingredient: 'Flour' },
  { goodId: 'choc', ingredient: 'Butter' },
  { goodId: 'choc', ingredient: 'Chocolate chips' },
  { goodId: 'snick', ingredient: 'flour ' },
  { goodId: 'snick', ingredient: 'Cinnamon' },
  { goodId: 'pecan', ingredient: 'Pecans' },
];

describe('boxes (BOX-01)', () => {
  it('lists one box’s contents in line order', () => {
    expect(boxContentsOf('box', lines).map((line) => line.goodId)).toEqual(['choc', 'snick']);
  });

  it('combines the ingredient names of the goods in a box, each name once', () => {
    expect(boxIngredientNames('box', lines, ingredients)).toEqual(['Flour', 'Butter', 'Chocolate chips', 'Cinnamon']);
    expect(boxIngredientNames('empty', lines, ingredients)).toEqual([]);
  });

  it('combines the allergens of the goods in a box with anything typed on the box', () => {
    const goods = [
      { goodId: 'choc', allergens: 'Wheat, Milk, Soy' },
      { goodId: 'snick', allergens: 'Wheat, Eggs, Milk' },
      { goodId: 'pecan', allergens: 'Tree nuts (pecans)' },
    ];
    expect(boxAllergens({ goodId: 'box', allergens: '' }, lines, goods)).toBe('Wheat, Milk, Soy, Eggs');
    expect(boxAllergens({ goodId: 'box', allergens: 'May contain nuts' }, lines, goods)).toMatch(/May contain nuts/);
  });
});

describe('look-only box goods (BOX-02)', () => {
  it('lists the goods in the shown boxes that aren’t sold on their own, in box order, each once', () => {
    const more = [...lines, { boxId: 'other', lineNo: 2, goodId: 'choc', qty: 2 }];
    expect(boxFlavorIds(['box', 'other'], new Set(['snick']), more)).toEqual(['choc', 'pecan']);
    expect(boxFlavorIds([], new Set(), more)).toEqual([]);
  });

  it('starts later only when every one of the good’s dates is still to come', () => {
    expect(startsLater({ availableDates: ['2026-12-20', '2026-12-24'] }, '2026-12-03')).toBe(true);
    expect(startsLater({ availableDates: ['2026-12-03', '2026-12-24'] }, '2026-12-03')).toBe(false);
    expect(startsLater({ availableDates: [] }, '2026-12-03')).toBe(false);
  });
});
