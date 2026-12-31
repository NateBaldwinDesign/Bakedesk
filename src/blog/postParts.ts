/**
 * The parts of a post page the template fills in by itself (BLOG-08): heading links for the table of contents,
 * related posts, share links, the updated date and the short author bio. Plain functions, so the build and tests
 * share them.
 */
import type { BlogIndex, PostSummary, PublicBlogAuthor } from '../logic/blogContracts';

/** The recipe card's link name, for Jump to recipe (BLOG-24); no heading in the post's writing takes it. */
export const RECIPE_CARD_ID = 'recipe';

/** The Print recipe button's wrapper; the blog's script shows it (`printRecipe.ts`). */
export const PRINT_RECIPE_ATTRIBUTE = 'data-print-recipe';

/** A heading's link name, such as "mix-the-dough", unique within the post. */
export function headingId(text: string, used: Set<string>): string {
  const base =
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'section';
  let id = base;
  for (let number = 2; used.has(id); number += 1) id = `${base}-${number}`;
  used.add(id);
  return id;
}

export interface PostHeading {
  id: string;
  text: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };

/** The main headings (h2 with a link name) in a post's cleaned writing, in order, as plain text. */
export function postHeadings(html: string): PostHeading[] {
  return [...html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)]
    .map(([, id = '', inner = '']) => ({
      id,
      text: inner
        .replace(/<[^>]*>/g, '')
        .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_match, name: string) => ENTITIES[name] ?? '')
        .trim(),
    }))
    .filter((heading) => heading.text !== '');
}

/** A table of contents shows only when a post has this many main headings. */
/** The affiliate disclosure shown at the top of a post when its box is ticked (BLOG-10, owner's wording 2026-12-28). */
export const DISCLOSURE_TEXT =
  'This post may contain affiliate links. If you buy through them, we may earn a small commission at no extra cost to you.';

export const CONTENTS_MIN_HEADINGS = 3;

/** Keep reading (BLOG-29): up to `count` other posts from the same category, newest first (the index is newest first). */
export function keepReading(index: BlogIndex, post: PostSummary, count = 3): PostSummary[] {
  if (!post.categorySlug) return [];
  return index.posts.filter((item) => item.slug !== post.slug && item.categorySlug === post.categorySlug).slice(0, count);
}

export interface ShareLink {
  name: 'Pinterest' | 'Facebook' | 'Email';
  href: string;
}

/** Plain share links: no outside script loads on the page, and nothing about the reader is sent until they tap one. */
export function shareLinks(url: string, title: string, imageUrl: string): ShareLink[] {
  const page = encodeURIComponent(url);
  const text = encodeURIComponent(title);
  return [
    {
      name: 'Pinterest',
      href: `https://www.pinterest.com/pin/create/button/?url=${page}&description=${text}${imageUrl ? `&media=${encodeURIComponent(imageUrl)}` : ''}`,
    },
    { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${page}` },
    { name: 'Email', href: `mailto:?subject=${text}&body=${page}` },
  ];
}

/** The day a post was last changed, when it's a different day from when it was published; else blank. */
export function updatedDay(post: Pick<PostSummary, 'updatedAt'>, publishedDay: string): string {
  const day = post.updatedAt.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && publishedDay !== '' && day > publishedDay ? day : '';
}

/** The start of the About words for the author box: whole sentences up to about `limit` characters. */
export function shortBio(aboutText: string, limit = 220): string {
  const text = aboutText.replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [];
  let bio = '';
  for (const sentence of sentences) {
    if ((bio + sentence).trim().length > limit) break;
    bio += sentence;
  }
  return bio.trim() || `${text.slice(0, limit - 1).trimEnd()}…`;
}

/**
 * The About the author section's words and photo (BLOG-14): what the baker wrote in the blog admin, else the start of
 * the shop's Our story words and its photo. A post with its own author shows only that author's words and photo, never
 * someone else's (BLOG-AUTHORS-01). Blank text means there's no section.
 */
export function postAuthor(
  author: BlogIndex['author'],
  shop: { aboutText: string; aboutImageUrl: string },
  picked?: PublicBlogAuthor,
): { text: string; imageUrl: string } {
  if (picked) return { text: picked.text, imageUrl: picked.imageUrl };
  const text = author.text.trim() || shortBio(shop.aboutText);
  return { text, imageUrl: text ? author.imageUrl || shop.aboutImageUrl : '' };
}
