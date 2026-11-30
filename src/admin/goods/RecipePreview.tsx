/**
 * The recipe Doc as Google exports it, cleaned by DOMPurify. This is the only file allowed to set HTML
 * (AGENTS.md); it is lazy-loaded so DOMPurify downloads only when the baker opens a preview.
 */
import DOMPurify from 'dompurify';
import { Typography } from '@mantine/core';

/** Keeps the recipe's words and structure; drops scripts and Google's own fonts and colors so the shop theme shows. */
export function cleanRecipeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: ['style', 'font', 'script', 'form', 'input', 'button', 'iframe'],
    FORBID_ATTR: ['style', 'class', 'id', 'color', 'face', 'bgcolor', 'background'],
  });
}

export default function RecipePreview({ html }: { html: string }) {
  return (
    <Typography>
      <div style={{ overflowWrap: 'anywhere' }} dangerouslySetInnerHTML={{ __html: cleanRecipeHtml(html) }} />
    </Typography>
  );
}
