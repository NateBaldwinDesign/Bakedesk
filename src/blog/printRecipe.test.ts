import { describe, expect, it, vi } from 'vitest';
import { wirePrintRecipe } from './printRecipe';

describe('wirePrintRecipe (BLOG-24)', () => {
  it('shows the Print recipe button and prints only the card until printing ends', () => {
    document.body.innerHTML = '<section data-recipe-card><div hidden data-print-recipe><button type="button">Print recipe</button></div></section>';
    const print = vi.fn(() => expect(document.documentElement.dataset.print).toBe('recipe'));
    wirePrintRecipe(document, print);
    const wrapper = document.querySelector<HTMLElement>('[data-print-recipe]')!;
    expect(wrapper.hidden).toBe(false);

    wrapper.querySelector('button')!.click();
    expect(print).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event('afterprint'));
    expect(document.documentElement.dataset.print).toBeUndefined();
  });

  it('does nothing on a post without a recipe card', () => {
    document.body.innerHTML = '<p>Story</p>';
    expect(() => wirePrintRecipe(document, vi.fn())).not.toThrow();
  });
});
