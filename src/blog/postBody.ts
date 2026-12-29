/**
 * The steps that ready a post's writing for its page (BLOG-03, D-230), shared by the blog build (`tools/blogContent.ts`,
 * in Node with jsdom) and the blog admin's preview (PREVIEW-01, in the browser), so both show the same thing.
 * DOMPurify runs first, in each place, with `POST_PURIFY`; `finishPostBody` does the rest on a page with no scripts.
 */
import { adSlotHtml, adSlotPositions } from './adSlots';
import { headingId, RECIPE_CARD_ID } from './postParts';
import { isVideoId, videoEmbedUrl } from './video';

export const POST_PURIFY = {
  FORBID_TAGS: ['style', 'font', 'script', 'form', 'input', 'button', 'iframe', 'object', 'embed'],
  ADD_ATTR: ['target'],
  FORBID_ATTR: ['style', 'class', 'id', 'color', 'face', 'bgcolor', 'background'],
};

/**
 * Takes writing already cleaned by DOMPurify and, on `document` (a page that runs nothing), turns h1s into h2s, names
 * the h2s for the table of contents, makes photos lazy (`photoPath` gives the site's own copy, or '' to keep the
 * address), turns video placeholders into players and puts in the hidden ad spaces.
 */
export function finishPostBody(document: Document, clean: string, photoPath: (src: string) => string = () => ''): string {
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
