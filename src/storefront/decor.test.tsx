import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { aboutBeforeFarmstand, decorSides, HERO_PHONE_START, parallaxOffset, parallaxStart, useDecorParallax } from './decor';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/storefront/Storefront.module.css', 'utf8');

describe('hero arc position', () => {
  it('raises the phone arc by 40px from its previous -42px bottom offset', () => {
    expect(css).toMatch(/\.heroArc\[data-arc='narrow'\]\s*\{[^}]*bottom: -2px;/);
  });

  it('raises the desktop arc by 40px while preserving the responsive hero padding', () => {
    expect(css).toMatch(/\.heroArc\[data-arc='wide'\]\s*\{[^}]*bottom: calc\(20px - clamp\(2rem, 6vw, 5\.5rem\)\);/);
  });
});

describe('parallax start and offset', () => {
  const wide = { sectionTop: 2000, visibleBottom: 2100, viewportHeight: 800, phone: false };

  it('keeps an icon where it is drawn until the scroll reaches its start', () => {
    expect(parallaxOffset({ start: 1200, scrollY: 1000 })).toBe(0);
  });

  it('drifts down at a quarter of the scroll after the start, so it scrolls slower', () => {
    expect(parallaxOffset({ start: 1200, scrollY: 1600 })).toBe(100);
  });

  it('on wide screens, starts as soon as the section comes on screen', () => {
    expect(parallaxStart(wide)).toBe(1200);
  });

  it('on phones, waits until the icon’s visible bottom is on screen, so it is seen where it is drawn', () => {
    expect(parallaxStart({ ...wide, phone: true })).toBe(1300);
  });

  it('on phones, holds the hero icons until their bottom is 60% of the way down the screen', () => {
    // Bottom at 700 px on an 800 px screen: already showing, but it waits 220 px until it reaches 480 px.
    expect(parallaxStart({ sectionTop: 0, visibleBottom: 700, viewportHeight: 800, phone: true, startAt: HERO_PHONE_START })).toBe(220);
    expect(parallaxStart({ sectionTop: 0, visibleBottom: 700, viewportHeight: 800, phone: false, startAt: HERO_PHONE_START })).toBe(0);
  });

  it('starts from the top of the page for icons already showing', () => {
    expect(parallaxStart({ sectionTop: 300, visibleBottom: 700, viewportHeight: 800, phone: true })).toBe(0);
    expect(parallaxStart({ sectionTop: 300, visibleBottom: 700, viewportHeight: 800, phone: false })).toBe(0);
  });
});

function Page() {
  useDecorParallax();
  return (
    <section>
      <div data-parallax data-testid="icon" />
      <div data-parallax="hero" data-testid="hero-icon" />
    </section>
  );
}

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
}

describe('useDecorParallax', () => {
  afterEach(() => {
    scrollTo(0);
    vi.restoreAllMocks();
  });

  it('moves the icons as the page scrolls', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    const { getByTestId } = render(<Page />);
    const icon = getByTestId('icon');
    expect(icon.style.getPropertyValue('--bd-parallax')).toBe('0.0px');

    scrollTo(400);
    vi.spyOn(icon.parentElement as HTMLElement, 'getBoundingClientRect').mockReturnValue({ top: -400 } as DOMRect);
    window.dispatchEvent(new Event('scroll'));
    expect(icon.style.getPropertyValue('--bd-parallax')).toBe('100.0px');
    // The hero icons drift much less, so they scroll almost as fast as the page.
    expect(getByTestId('hero-icon').style.getPropertyValue('--bd-parallax')).toBe('32.0px');
  });

  it('on a phone-width screen, waits until the icon is fully on screen, then drifts', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(-50);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
    const { getByTestId } = render(<Page />);
    const icon = getByTestId('icon');
    const section = icon.parentElement as HTMLElement;
    const placeSection = (top: number) =>
      vi.spyOn(section, 'getBoundingClientRect').mockReturnValue({ top, height: 1000 } as DOMRect);

    // The section's top is 700 px down the screen: the icon's bottom (850 px) is still below the screen's bottom.
    scrollTo(1300);
    placeSection(700);
    window.dispatchEvent(new Event('scroll'));
    expect(icon.style.getPropertyValue('--bd-parallax')).toBe('0.0px');

    // 400 px further on, the icon has been fully on screen for 350 px.
    scrollTo(1700);
    placeSection(300);
    window.dispatchEvent(new Event('scroll'));
    expect(icon.style.getPropertyValue('--bd-parallax')).toBe('87.5px');
  });

  it('leaves the icons still for visitors who ask for reduced motion', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const { getByTestId } = render(<Page />);
    expect(getByTestId('icon').style.getPropertyValue('--bd-parallax')).toBe('');
  });
});

describe('storefront label and separator colors', () => {
  const ruleFor = (selector: string) => {
    const match = new RegExp(`\\n${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(css);
    return match?.[1] ?? '';
  };

  it('makes the farmstand banner about 8 px taller than the old News strip (BANNER-02)', () => {
    expect(ruleFor('.strip')).toContain('padding-block: calc(var(--mantine-spacing-xs) + 0.25rem)');
  });

  it('keeps open banner colors and uses chrome with standard text and icons when closed', () => {
    expect(ruleFor('.strip')).toContain('background-color: var(--bd-color-accent)');
    expect(ruleFor('.strip')).toContain('color: var(--bd-color-text-on-accent)');
    expect(ruleFor(".strip[data-open='false']")).toContain('background-color: var(--bd-chrome)');
    expect(ruleFor(".strip[data-open='false']")).toContain('color: var(--bd-color-text)');
    expect(ruleFor('.stripButton')).toContain('color: inherit');
  });

  it('centers the banner icon and text together as one unit', () => {
    expect(ruleFor('.stripButton')).toContain('display: flex');
    expect(ruleFor('.stripButton')).toContain('justify-content: center');
    expect(ruleFor('.stripButton')).toContain('gap: var(--mantine-spacing-xs)');
    expect(ruleFor('.stripButton')).toContain('text-align: center');
    expect(ruleFor('.stripIcon')).toContain('flex: none');
    expect(ruleFor('.stripText')).not.toContain('flex: 1');
    expect(ruleFor('.stripText')).toContain('overflow-wrap: anywhere');
  });

  it('keeps the farmstand heading beside its photo rather than centered above or below it', () => {
    expect(ruleFor('.headWithPhoto')).toContain('flex-direction: row');
    expect(ruleFor('.headWithPhoto > .sectionHead')).toContain('min-width: 0');
  });

  it('scales the square farmstand photo from 5rem on phones to 10rem on desktop', () => {
    expect(ruleFor('.farmstandPhoto')).toContain('width: clamp(5rem, 15vw, 10rem)');
    expect(ruleFor('.farmstandPhoto')).toContain('height: clamp(5rem, 15vw, 10rem)');
  });

  it('keeps hero eyebrows in the label color (secondary color when chosen), like other eyebrows', () => {
    expect(ruleFor('.eyebrow')).toContain('var(--bd-color-label-text)');
    expect(ruleFor('.eyebrowAccent')).not.toContain('color:');
  });

  it('uses the self-hosted Shadows Into Light Two font for storefront eyebrows', () => {
    expect(ruleFor('.eyebrow')).toContain("font-family: 'Shadows Into Light Two', cursive");
    const fonts = readFileSync('src/theme/fonts.css', 'utf8');
    const face = fonts.match(/@font-face\s*\{[^}]*font-family: 'Shadows Into Light Two';[^}]*\}/)?.[0];
    expect(face).toContain('font-display: swap');
    expect(face).toContain("url('/fonts/shadows-into-light-two/latin-400-normal.woff2')");
    expect(readFileSync('public/fonts/shadows-into-light-two/latin-400-normal.woff2').subarray(0, 4).toString()).toBe('wOF2');
    expect(readFileSync('public/fonts/shadows-into-light-two/OFL.txt', 'utf8')).toContain('SIL OPEN FONT LICENSE');
  });

  it('draws the separator wheat in the accent (primary) color', () => {
    expect(ruleFor('.separator')).toContain('var(--bd-color-accent)');
    expect(ruleFor('.separator')).not.toContain('label-text');
  });

  it('overlays smaller body-font captions at the bottom of photos, with the fade confined to the caption padding', () => {
    expect(ruleFor('.galleryItem')).toContain('display: grid');
    expect(ruleFor('.galleryPhoto')).toContain('grid-area: 1 / 1');
    const caption = ruleFor('.galleryCaption');
    expect(caption).toContain('grid-area: 1 / 1');
    expect(caption).toContain('align-self: end');
    expect(caption).toContain('font-family: var(--mantine-font-family)');
    expect(caption).not.toContain('font-family-headings');
    expect(caption).toContain('padding: var(--mantine-spacing-md)');
    expect(caption).toContain('transparent) var(--mantine-spacing-md)');
    expect(ruleFor('.galleryPhoto')).not.toContain('gradient');
    expect(caption).not.toContain('height:');
  });
});

describe('About before the Farmstand (SF-LAYOUT-01)', () => {
  it('moves About to just before the Farmstand, and leaves lists without both alone', () => {
    const key = (k: string) => k;
    expect(aboutBeforeFarmstand(['menu', 'farmstand', 'about', 'faq'], key)).toEqual(['menu', 'about', 'farmstand', 'faq']);
    expect(aboutBeforeFarmstand(['menu', 'about', 'faq'], key)).toEqual(['menu', 'about', 'faq']);
    expect(aboutBeforeFarmstand(['menu', 'farmstand', 'faq'], key)).toEqual(['menu', 'farmstand', 'faq']);
  });

  it('keeps the faint icons zigzagging in the new order', () => {
    const shown = new Set(['menu', 'farmstand', 'about'] as const);
    expect([...decorSides(shown)]).toEqual([['menu', 'left'], ['farmstand', 'right'], ['about', 'left']]);
    expect([...decorSides(shown, true)]).toEqual([['menu', 'left'], ['about', 'right'], ['farmstand', 'left']]);
  });
});
