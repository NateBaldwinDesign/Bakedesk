/**
 * Readies a post's body for its page at build time (BLOG-03, D-230): cleans the HTML with DOMPurify, as the recipe
 * preview does, and places the hidden ad spaces between top-level blocks (D-227). Runs in Node, with jsdom as the page.
 */
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { adSlotHtml } from '../src/blog/adSlots.ts';
import { finishPostBody, POST_PURIFY } from '../src/blog/postBody.ts';

/** An ad space, filled or removed when the page is built (BLOG-23). */
export { adSlotHtml };

/** Every photo address in a post's writing, before cleaning (BLOG-06 copies the Drive ones into the site). */
export function imageSources(html: string): string[] {
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  document.body.innerHTML = html;
  return [...document.body.querySelectorAll('img')].map((image) => image.getAttribute('src') ?? '').filter(Boolean);
}

/** `photoPath` gives the site's own copy of a photo, or '' to keep its address (BLOG-06). The steps are shared with the preview (PREVIEW-01). */
export function preparePostBody(html: string, photoPath: (src: string) => string = () => ''): string {
  const { window } = new JSDOM('<!doctype html><body></body>');
  return finishPostBody(window.document, createDOMPurify(window).sanitize(html, POST_PURIFY), photoPath);
}
