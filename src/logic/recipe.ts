/** Recipe helpers shared by the admin app and the shop script: scaling amounts, the method and notes text, and the recipe Doc. */

export interface RecipeLine {
  ingredient: string;
  qty: number | null;
  unit: string;
  note: string;
}

/** An amount times the batch multiplier, rounded to two decimals. */
export const scaleQty = (qty: number | null, multiplier: number) =>
  qty === null ? null : Math.round(qty * multiplier * 100) / 100;

/** An amount for reading: "1.5", "2", "1,250". */
export const formatQty = (qty: number | null) =>
  qty === null ? '' : qty.toLocaleString('en-US', { maximumFractionDigits: 2 });

export const recipeDocUrl = (docId: string) => `https://docs.google.com/document/d/${docId}/edit`;

/** The Doc as a PDF, which Safari can print even when the Home Screen app can't (D-212). */
export const recipePrintUrl = (docId: string) => `https://docs.google.com/document/d/${docId}/export?format=pdf`;

/** The longest method or notes text a good keeps (a Sheet cell holds 50,000 characters). */
export const MAX_RECIPE_TEXT = 20_000;

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export interface RecipeDocContent {
  method: { heading: string; steps: string[] }[];
  notes: string[];
}

export type RecipeSection = RecipeDocContent['method'][number];

const lines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

/** The Method box: one step per line; a line starting with "## " starts a section with that heading (FB-11). */
export function parseMethod(text: string): RecipeSection[] {
  const sections: RecipeSection[] = [];
  for (const line of lines(text)) {
    const heading = /^##\s*(.*)$/.exec(line);
    if (heading) sections.push({ heading: heading[1]?.trim() ?? '', steps: [] });
    else if (sections.length === 0) sections.push({ heading: '', steps: [line] });
    else sections[sections.length - 1]?.steps.push(line);
  }
  return sections;
}

/** The sections written back as Method box text. */
export const methodText = (sections: readonly RecipeSection[]) =>
  sections.map((section) => [...(section.heading ? [`## ${section.heading}`] : []), ...section.steps].join('\n')).join('\n\n');

/** The Notes box: one note per line. */
export const parseNotes = (text: string) => lines(text);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', deg: '\u00b0' };

const blockText = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
      if (!entity.startsWith('#')) return ENTITIES[entity.toLowerCase()] ?? whole;
      const code = entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .replace(/\s+/g, ' ')
    .trim();

const METHOD_WORDS = /^(method|instructions|directions|steps)\s*:?$/i;
const NOTES_WORDS = /^notes?\s*:?$/i;
const OTHER_WORDS = /^(yield|ingredients)\s*:?$/i;

/**
 * The method and notes from a recipe Doc exported as HTML, as Method and Notes box text, for the baker to check
 * before saving (FB-11). Finds the Method and Notes headings by their words; when there are none, the whole Doc goes
 * in Notes so nothing is lost and `found` is false.
 */
export function recipeFromDocHtml(html: string): { method: string; notes: string; found: boolean } {
  const body = html.replace(/<(style|script|head)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const blocks = [...body.matchAll(/<(h[1-6]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((match) => ({ heading: (match[1] ?? '').toLowerCase().startsWith('h'), text: blockText(match[2] ?? '') }))
    .filter((block) => block.text !== '');
  let part: 'none' | 'method' | 'notes' | 'other' = 'none';
  let found = false;
  const method: RecipeSection[] = [];
  const notes: string[] = [];
  for (const block of blocks) {
    if (METHOD_WORDS.test(block.text) || NOTES_WORDS.test(block.text) || OTHER_WORDS.test(block.text)) {
      part = METHOD_WORDS.test(block.text) ? 'method' : NOTES_WORDS.test(block.text) ? 'notes' : 'other';
      found ||= part !== 'other';
    } else if (part === 'method' && block.heading) {
      method.push({ heading: block.text, steps: [] });
    } else if (part === 'method') {
      if (method.length === 0) method.push({ heading: '', steps: [] });
      method[method.length - 1]?.steps.push(block.text);
    } else if (part === 'notes') {
      notes.push(block.text);
    }
  }
  if (!found) return { method: '', notes: blocks.map((block) => block.text).join('\n'), found: false };
  return { method: methodText(method), notes: notes.join('\n'), found: true };
}

/** The recipe Doc: a printable copy BakeDesk rewrites from the good's recipe each time (FB-11). */
export function recipeDocHtml(recipe: { name: string; yieldQty: number | null; yieldUnit: string; ingredients: RecipeLine[]; content?: RecipeDocContent }) {
  const name = escapeHtml(recipe.name);
  const method = recipe.content?.method ?? [];
  const notes = recipe.content?.notes ?? [];
  const yieldText = [formatQty(recipe.yieldQty), recipe.yieldUnit].filter(Boolean).map(escapeHtml).join(' ');
  const rows = recipe.ingredients
    .map((line) => `<tr><td>${escapeHtml(line.ingredient)}</td><td>${formatQty(line.qty)}</td><td>${escapeHtml(line.unit)}</td><td>${escapeHtml(line.note)}</td></tr>`)
    .join('');
  const table = rows
    ? `<table><tr><th>Ingredient</th><th>Amount</th><th>Unit</th><th>Note</th></tr>${rows}</table>`
    : '<p>Add the ingredients in BakeDesk.</p>';
  return [
    `<html><head><meta charset="utf-8"><title>Recipe: ${name}</title></head><body>`,
    `<h1>${name}</h1>`,
    '<p>A printable copy made by BakeDesk. Change the recipe in BakeDesk: this Doc is rewritten the next time you print it.</p>',
    `<h2>Yield</h2><p>${yieldText || 'Not set yet'}</p>`,
    `<h2>Ingredients</h2>${table}`,
    `<h2>Method</h2>${method.length > 0
      ? method.map((section) => `${section.heading ? `<h3>${escapeHtml(section.heading)}</h3>` : ''}<ol>${section.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>`).join('')
      : '<p>No method yet. Add it in BakeDesk.</p>'}`,
    `<h2>Notes</h2>${notes.map((note) => `<p>${escapeHtml(note)}</p>`).join('') || '<p></p>'}`,
    '</body></html>',
  ].join('');
}
