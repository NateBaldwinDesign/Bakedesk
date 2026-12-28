/**
 * A post's first few lines as plain text (BLOG-17), for its card when the baker wrote no summary. The shop script
 * makes it when it writes the public copy; the blog shows it as plain text, never as HTML.
 */

/** About two or three lines on a card. */
export const POST_SUMMARY_LENGTH = 200;

/** Parts of a post that aren't its words: photos with captions, videos, scripts and styles. */
const NOT_WORDS = /<(figure|iframe|script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi;
const BREAKS = /<\/?(p|div|h[1-6]|li|ul|ol|blockquote|br|hr|section|tr|td|th)\b[^>]*>/gi;
const TAG = /<[^>]*>/g;

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  ndash: '–',
  mdash: '—',
  hellip: '…',
};

function codePoint(code: number): string {
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === '#') return codePoint(name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10));
    return NAMED[name.toLowerCase()] ?? whole;
  });
}

/** The post's writing as plain words: tags, photos and videos taken out, spaces collapsed. */
export function postPlainText(html: string): string {
  const words = html.replace(NOT_WORDS, ' ').replace(BREAKS, ' ').replace(TAG, '');
  return decodeEntities(words).replace(/\s+/g, ' ').trim();
}

/** The first `max` characters of the post's words, cut at a word and ended with "…"; the whole text when it is short. */
export function postSummary(html: string, max = POST_SUMMARY_LENGTH): string {
  const text = postPlainText(html);
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const space = cut.lastIndexOf(' ');
  const words = (space > max / 2 ? cut.slice(0, space) : text.slice(0, max)).replace(/[\s,;:.!?–—-]+$/, '');
  return `${words}…`;
}
