import { describe, expect, it } from 'vitest';
import { goodIconKind } from './goodIcon';

describe('goodIconKind (PHOTO-ICON-01)', () => {
  it('picks the icon from the category name first, then the good name', () => {
    expect(goodIconKind('Cookies', 'Chocolate chip')).toBe('cookie');
    expect(goodIconKind('Breads', 'Country loaf')).toBe('bread');
    expect(goodIconKind('', 'Sourdough loaf')).toBe('bread');
    expect(goodIconKind('Specials', 'Birthday cake')).toBe('cake');
    expect(goodIconKind('Pies & tarts', 'Apple')).toBe('pie');
  });

  it('isn’t fooled by words inside other words', () => {
    expect(goodIconKind('', 'Shortbread')).toBe('cookie');
    expect(goodIconKind('', 'Cheesecake')).toBe('cake');
    expect(goodIconKind('', 'Cupcakes')).toBe('cake');
    expect(goodIconKind('', 'Piece of toast')).toBe('bread');
  });

  it('falls back to a general bakery icon when nothing matches', () => {
    expect(goodIconKind('', '')).toBe('bakery');
    expect(goodIconKind('Seasonal', 'The usual')).toBe('bakery');
  });

  it('ignores letter case', () => {
    expect(goodIconKind('COOKIES', '')).toBe('cookie');
  });
});

describe('goodIconKind for boxes', () => {
  it('always shows a box for a box', () => {
    expect(goodIconKind('Cookies', 'Holiday cookies', true)).toBe('box');
  });
});
