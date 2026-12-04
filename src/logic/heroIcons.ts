/**
 * The three faint icons in the arc behind the storefront hero (SF-HEROICONS-01). The baker picks them for the shop and,
 * if she likes, for each drop. Saved in the Sheet as a short list of names like `apple,wheat,carrot`; blank means the
 * defaults. The browser turns each name into its picture.
 */
import { z } from 'zod';

export const HERO_ICON_NAMES = [
  'apple',
  'wheat',
  'carrot',
  'bread',
  'baguette',
  'cake',
  'cookie',
  'cookie-man',
  'egg',
  'chef-hat',
  'pumpkin-scary',
  'lemon',
  'cherry',
  'leaf',
  'plant',
  'sun',
  'heart',
  'star',
  'chicken',
  'christmas-tree',
  'gift',
  'confetti',
  'glass-champagne',
  'building-store',
  'cake-roll',
  'pizza',
  'cheese',
  'eggs',
  'egg-cracked',
  'grape',
  'melon',
  'mushroom',
  'pepper',
  'wood',
  'ball-american-football',
  'ball-basketball',
  'ball-baseball',
  'shirt-sport',
  'building-stadium',
  'kayak',
  'olympic-torch',
  'ice-skating',
  'bike',
  'flag',
  'jewish-star',
  'candle',
  'menorah',
  'feather',
  'matchstick',
  'lighter',
] as const;
export type HeroIconName = (typeof HERO_ICON_NAMES)[number];
export const heroIconNameSchema = z.enum(HERO_ICON_NAMES);
/** Left, middle and right; the same icon may be picked more than once. */
export type HeroIcons = [HeroIconName, HeroIconName, HeroIconName];
/** An array of exactly three rather than `z.tuple`, which would add zod's tuple code to every page (bundle budget). */
export const heroIconsSchema = z
  .array(heroIconNameSchema)
  .length(3)
  .transform((names) => names as HeroIcons);

export const DEFAULT_HERO_ICONS: HeroIcons = ['apple', 'wheat', 'carrot'];

/** The three icons in a Sheet cell, or null when it is blank or isn't exactly three icons BakeDesk knows. */
export function heroIconsOf(cell: string | undefined): HeroIcons | null {
  const names = (cell ?? '')
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name !== '');
  const parsed = heroIconsSchema.safeParse(names);
  return parsed.success ? parsed.data : null;
}

/** The text saved in the Sheet: the names joined by commas, or blank for the defaults. */
export function heroIconsCell(icons: HeroIcons | null | undefined): string {
  return icons ? icons.join(',') : '';
}

/** What the hero shows: the drop's own icons, else the shop's, else the defaults. */
export function shownHeroIcons(dropIcons: HeroIcons | null | undefined, shopIcons: HeroIcons | null | undefined): HeroIcons {
  return dropIcons ?? shopIcons ?? DEFAULT_HERO_ICONS;
}
