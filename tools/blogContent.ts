/**
 * Readies a post's body for its page at build time (BLOG-03, D-230): cleans the HTML with DOMPurify, as the recipe
 * preview does, and places the hidden ad spaces between top-level blocks (D-227). Runs in Node, with jsdom as the page.
 */
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { adSlotPositions } from '../src/blog/adSlots.ts';
import { headingId, RECIPE_CARD_ID } from '../src/blog/postParts.ts';
import { isVideoId, videoEmbedUrl } from '../src/blog/video.ts';

const PURIFY = {
  FORBID_TAGS: ['style', 'font', 'script', 'form', 'input', 'button', 'iframe', 'object', 'embed'],
  ADD_ATTR: ['target'],
  FORBID_ATTR: ['style', 'class', 'id', 'color', 'face', 'bgcolor', 'background'],
};

/** An ad space: reserved at a fixed size, hidden until ads are switched on in Phase 5. */
export const adSlotHtml = (number: number) => `<aside data-ad-slot="${number}" hidden aria-hidden="true"></aside>`;

/** Every photo address in a post's writing, before cleaning (BLOG-06 copies the Drive ones into the site). */
export function imageSources(html: string): string[] {
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  document.body.innerHTML = html;
  return [...document.body.querySelectorAll('img')].map((image) => image.getAttribute('src') ?? '').filter(Boolean);
}

/** `photoPath` gives the site's own copy of a photo, or '' to keep its address (BLOG-06). */
export function preparePostBody(html: string, photoPath: (src: string) => string = () => ''): string {
  const { window } = new JSDOM('<!doctype html><body></body>');
  const clean = createDOMPurify(window).sanitize(html, PURIFY);
  const { document } = window;
  document.body.innerHTML = clean;
  // The post's title is the page's one h1, so any h1 in the body becomes an h2.
  for (const heading of [...document.body.querySelectorAll('h1')]) {
    const replacement = document.createElement('h2');
    replacement.append(...heading.childNodes);
    heading.replaceWith(replacement);
  }
  // Main headings get link names, for the table of contents (BLOG-08). The recipe card's name is kept free (BLOG-24).
  const used = new Set<string>([RECIPE_CARD_ID]);
  for (const heading of document.body.querySelectorAll('h2')) heading.id = headingId(heading.textContent ?? '', used);
  for (const image of document.body.querySelectorAll('img')) {
    image.setAttribute('loading', 'lazy');
    const copy = photoPath(image.getAttribute('src') ?? '');
    if (copy) image.setAttribute('src', copy);
  }
  // Videos: only a valid YouTube ID becomes a player, always the privacy-enhanced one (BLOG-10, D-235).
  for (const placeholder of [...document.body.querySelectorAll('[data-video]')]) {
    const id = placeholder.getAttribute('data-video') ?? '';
    if (placeholder.tagName !== 'DIV' || !isVideoId(id)) {
      placeholder.remove();
      continue;
    }
    const frame = document.createElement('iframe');
    frame.setAttribute('src', videoEmbedUrl(id));
    frame.setAttribute('title', 'Video');
    frame.setAttribute('loading', 'lazy');
    frame.setAttribute('allow', 'encrypted-media; picture-in-picture; fullscreen');
    frame.setAttribute('allowfullscreen', '');
    frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    const box = document.createElement('div');
    box.setAttribute('data-video-frame', '');
    box.append(frame);
    placeholder.replaceWith(box);
  }
  for (const link of document.body.querySelectorAll('a[target]')) link.setAttribute('rel', 'noopener');
  const blocks = [...document.body.children];
  const positions = adSlotPositions(blocks.map((block) => ({ tag: block.tagName.toLowerCase(), text: (block.textContent ?? '').trim().length })));
  positions.forEach((index, number) => blocks[index]!.insertAdjacentHTML('afterend', adSlotHtml(number + 1)));
  return document.body.innerHTML;
}
