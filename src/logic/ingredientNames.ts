/**
 * Ingredient suggestions (INGREDIENTS-01): the names the shop already uses plus a starter list of common baking
 * ingredients, matched as the baker types so the same ingredient is spelled the same way in every recipe.
 */

/** Common baking ingredients, offered even before any recipe uses them. */
export const STARTER_INGREDIENTS: readonly string[] = [
  // Flours and grains
  'All-purpose flour', 'Bread flour', 'Cake flour', 'Pastry flour', 'Whole wheat flour', 'Rye flour', 'Spelt flour',
  'Semolina', 'Almond flour', 'Rice flour', 'Oat flour', 'Cornmeal', 'Cornstarch', 'Rolled oats', 'Wheat germ',
  'Vital wheat gluten',
  // Sugars and sweeteners
  'Granulated sugar', 'Brown sugar', 'Dark brown sugar', 'Powdered sugar', 'Turbinado sugar', 'Honey', 'Maple syrup',
  'Molasses', 'Corn syrup', 'Agave syrup',
  // Fats
  'Butter', 'Unsalted butter', 'Salted butter', 'Vegan butter', 'Olive oil', 'Vegetable oil', 'Coconut oil', 'Shortening',
  'Lard',
  // Dairy and eggs
  'Eggs', 'Egg yolks', 'Egg whites', 'Whole milk', 'Buttermilk', 'Heavy cream', 'Sour cream', 'Cream cheese',
  'Plain yogurt', 'Mascarpone', 'Ricotta', 'Evaporated milk', 'Sweetened condensed milk', 'Milk powder', 'Oat milk',
  'Almond milk', 'Cheddar cheese', 'Parmesan cheese',
  // Leaveners and salt
  'Active dry yeast', 'Instant yeast', 'Sourdough starter', 'Baking soda', 'Baking powder', 'Cream of tartar', 'Salt',
  'Kosher salt', 'Flaky sea salt',
  // Liquids
  'Water', 'Coffee', 'Espresso powder', 'Lemon juice', 'Orange juice',
  // Flavorings and spices
  'Vanilla extract', 'Vanilla bean', 'Almond extract', 'Cinnamon', 'Nutmeg', 'Ginger', 'Cloves', 'Allspice', 'Cardamom',
  'Pumpkin pie spice', 'Lemon zest', 'Orange zest', 'Cocoa powder', 'Dutch-process cocoa',
  // Chocolate
  'Dark chocolate', 'Semisweet chocolate chips', 'Milk chocolate', 'White chocolate',
  // Nuts and seeds
  'Almonds', 'Pecans', 'Walnuts', 'Hazelnuts', 'Pistachios', 'Cashews', 'Macadamia nuts', 'Peanut butter',
  'Sesame seeds', 'Poppy seeds', 'Sunflower seeds', 'Pumpkin seeds', 'Flaxseed', 'Chia seeds', 'Shredded coconut',
  // Fruit and vegetables
  'Apples', 'Bananas', 'Blueberries', 'Raspberries', 'Strawberries', 'Cherries', 'Cranberries', 'Dried cranberries',
  'Raisins', 'Dates', 'Lemons', 'Oranges', 'Peaches', 'Rhubarb', 'Pumpkin puree', 'Carrots', 'Zucchini', 'Jam',
  // Savory
  'Garlic', 'Onion', 'Rosemary', 'Thyme', 'Black pepper', 'Olives', 'Jalapeños',
];

export interface LibraryEntry {
  name: string;
  /** How many goods use this name; 0 for a starter name no recipe uses yet. */
  uses: number;
}

/** Names that differ only by capitals or spaces count as the same ingredient. */
export const ingredientKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * One entry per ingredient: every name in `rows`, keeping its most used spelling, then the starter names
 * no recipe uses yet. Sorted A to Z.
 */
export function ingredientLibrary(rows: readonly { goodId: string; ingredient: string }[], starter: readonly string[]): LibraryEntry[] {
  const byKey = new Map<string, { goods: Set<string>; spellings: Map<string, Set<string>> }>();
  for (const { goodId, ingredient } of rows) {
    const name = ingredient.trim().replace(/\s+/g, ' ');
    if (name === '') continue;
    const key = ingredientKey(name);
    const entry = byKey.get(key) ?? { goods: new Set(), spellings: new Map() };
    entry.goods.add(goodId);
    entry.spellings.set(name, (entry.spellings.get(name) ?? new Set()).add(goodId));
    byKey.set(key, entry);
  }
  const library: LibraryEntry[] = [];
  for (const { goods, spellings } of byKey.values()) {
    let best = '';
    let bestCount = -1;
    for (const [spelling, goodIds] of spellings) {
      if (goodIds.size > bestCount) [best, bestCount] = [spelling, goodIds.size];
    }
    library.push({ name: best, uses: goods.size });
  }
  for (const name of starter) {
    const key = ingredientKey(name);
    if (byKey.has(key)) continue;
    byKey.set(key, { goods: new Set(), spellings: new Map() });
    library.push({ name, uses: 0 });
  }
  return library.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}

/** How well a name matches: 0 starts with the text, 1 a word starts with it, 2 contains it, null no match. */
function matchRank(key: string, typed: string): number | null {
  if (key.startsWith(typed)) return 0;
  if (key.split(/[\s-]+/).some((word) => word.startsWith(typed))) return 1;
  return key.includes(typed) ? 2 : null;
}

export const SUGGEST_MIN_LETTERS = 3;
export const SUGGEST_LIMIT = 8;

/**
 * The names to offer for what the baker typed: nothing under 3 letters; best matches first, and names the shop
 * already uses before starter names. `exclude` leaves out names (such as the one being renamed).
 */
export function suggestIngredients(
  library: readonly LibraryEntry[],
  typed: string,
  { limit = SUGGEST_LIMIT, exclude = [] }: { limit?: number; exclude?: readonly string[] } = {},
): string[] {
  const text = ingredientKey(typed);
  if (text.replace(/\s/g, '').length < SUGGEST_MIN_LETTERS) return [];
  const skip = new Set(exclude.map(ingredientKey));
  return library
    .flatMap((entry) => {
      const key = ingredientKey(entry.name);
      const rank = skip.has(key) ? null : matchRank(key, text);
      return rank === null ? [] : [{ entry, rank }];
    })
    .sort((a, b) => a.rank - b.rank || Number(b.entry.uses > 0) - Number(a.entry.uses > 0) || b.entry.uses - a.entry.uses)
    .slice(0, limit)
    .map(({ entry }) => entry.name);
}
