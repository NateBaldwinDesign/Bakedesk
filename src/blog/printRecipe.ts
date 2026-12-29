/**
 * Print recipe (BLOG-24): shows the recipe card's button, and while the page prints from it marks the page so
 * print.css puts only the card on paper. Without JavaScript the button stays hidden and the page prints whole.
 */
import { PRINT_RECIPE_ATTRIBUTE } from './postParts';

export function wirePrintRecipe(page: Document, print: () => void) {
  const root = page.documentElement;
  const view = page.defaultView;
  for (const wrapper of page.querySelectorAll<HTMLElement>(`[${PRINT_RECIPE_ATTRIBUTE}]`)) {
    wrapper.hidden = false;
    wrapper.querySelector('button')?.addEventListener('click', () => {
      root.dataset.print = 'recipe';
      view?.addEventListener('afterprint', () => delete root.dataset.print, { once: true });
      print();
    });
  }
}
