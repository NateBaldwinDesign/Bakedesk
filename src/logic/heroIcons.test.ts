import { describe, expect, it } from 'vitest';
import { DEFAULT_HERO_ICONS, HERO_ICON_NAMES, heroIconsCell, heroIconsOf, shownHeroIcons } from './heroIcons';

describe('hero icons (SF-HEROICONS-01)', () => {
  it('defaults to the apple, wheat and carrot', () => {
    expect(DEFAULT_HERO_ICONS).toEqual(['apple', 'wheat', 'carrot']);
    expect(DEFAULT_HERO_ICONS.every((name) => HERO_ICON_NAMES.includes(name))).toBe(true);
  });

  it('reads three known icons from a Sheet cell, forgiving spaces and capitals', () => {
    expect(heroIconsOf('cake, Cookie ,LEMON')).toEqual(['cake', 'cookie', 'lemon']);
    expect(heroIconsOf('menorah,wood,ball-american-football')).toEqual(['menorah', 'wood', 'ball-american-football']);
  });

  it('reads a blank, short, long or unknown cell as none, so the storefront falls back', () => {
    for (const cell of ['', '   ', 'cake,cookie', 'cake,cookie,lemon,star', 'cake,cookie,rocket', '=cake', undefined]) {
      expect(heroIconsOf(cell), String(cell)).toBeNull();
    }
  });

  it('writes the cell back as a plain list, or blank for the defaults', () => {
    expect(heroIconsCell(['cake', 'cookie', 'lemon'])).toBe('cake,cookie,lemon');
    expect(heroIconsCell(null)).toBe('');
  });

  it('shows the drop’s icons first, then the shop’s, then the defaults', () => {
    expect(shownHeroIcons(['star', 'heart', 'star'], ['cake', 'cookie', 'lemon'])).toEqual(['star', 'heart', 'star']);
    expect(shownHeroIcons(null, ['cake', 'cookie', 'lemon'])).toEqual(['cake', 'cookie', 'lemon']);
    expect(shownHeroIcons(null, null)).toEqual(['apple', 'wheat', 'carrot']);
  });
});
