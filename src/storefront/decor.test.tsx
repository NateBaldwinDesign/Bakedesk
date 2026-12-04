import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { PHONE_PARALLAX_START, parallaxOffset, useDecorParallax } from './decor';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/storefront/Storefront.module.css', 'utf8');

describe('parallaxOffset', () => {
  it('keeps an icon where it is drawn until its section comes on screen', () => {
    expect(parallaxOffset({ sectionTop: 2000, scrollY: 1000, viewportHeight: 800 })).toBe(0);
  });

  it('drifts down at a quarter of the scroll once the section is showing, so it scrolls slower', () => {
    expect(parallaxOffset({ sectionTop: 2000, scrollY: 1600, viewportHeight: 800 })).toBe(100);
  });

  it('starts from the top of the page for sections already showing', () => {
    expect(parallaxOffset({ sectionTop: 300, scrollY: 0, viewportHeight: 800 })).toBe(0);
    expect(parallaxOffset({ sectionTop: 300, scrollY: 400, viewportHeight: 800 })).toBe(100);
  });

  it('on phones, waits until the section’s top is 40% down the screen, so each icon shows where it is drawn first', () => {
    const phone = { sectionTop: 2000, viewportHeight: 800, startAt: PHONE_PARALLAX_START };
    expect(parallaxOffset({ ...phone, scrollY: 1600 })).toBe(0);
    expect(parallaxOffset({ ...phone, scrollY: 1680 })).toBe(0);
    expect(parallaxOffset({ ...phone, scrollY: 2080 })).toBe(100);
  });
});

function Page() {
  useDecorParallax();
  return (
    <section>
      <div data-parallax data-testid="icon" />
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
  });

  it('starts the drift later on a phone-width screen', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    const { getByTestId } = render(<Page />);
    const icon = getByTestId('icon');

    // The section's top is 500 px down the screen: on screen, but not yet 40% of the way up.
    scrollTo(1500);
    vi.spyOn(icon.parentElement as HTMLElement, 'getBoundingClientRect').mockReturnValue({ top: 500 } as DOMRect);
    window.dispatchEvent(new Event('scroll'));
    expect(icon.style.getPropertyValue('--bd-parallax')).toBe('0.0px');
  });

  it('leaves the icons still for visitors who ask for reduced motion', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const { getByTestId } = render(<Page />);
    expect(getByTestId('icon').style.getPropertyValue('--bd-parallax')).toBe('');
  });
});

describe('storefront label and separator colors', () => {
  const ruleFor = (selector: string) => {
    const match = new RegExp(`\\n${selector.replace('.', '\\.')} \\{([^}]*)\\}`).exec(css);
    return match?.[1] ?? '';
  };

  it('keeps hero eyebrows in the label color (secondary color when chosen), like other eyebrows', () => {
    expect(ruleFor('.eyebrow')).toContain('var(--bd-color-label-text)');
    expect(ruleFor('.eyebrowAccent')).not.toContain('color:');
  });

  it('draws the separator wheat in the accent (primary) color', () => {
    expect(ruleFor('.separator')).toContain('var(--bd-color-accent)');
    expect(ruleFor('.separator')).not.toContain('label-text');
  });
});
