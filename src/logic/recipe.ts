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

const METHOD_WORDS = /^(method|instructions?|directions?|steps|procedure|preparation|how to make( it)?|to make)\b/i;
const NOTES_WORDS = /^(notes?|tips?|baker'?s notes?|storage|to store)\b/i;
const OTHER_WORDS = /^(yield|ingredients?|makes|serves|servings|you('ll| will) need|what you need|equipment)\b/i;
const QUANTITY_LINE = /^(\d|[\u00bc-\u00be\u2150-\u215e]|a (cup|pinch|dash)|one |two |half )/i;
const BAKEDESK_LINES = /^(a snapshot of the ingredients|a printable copy made by bakedesk|write the steps here|no method yet|add the ingredients in bakedesk|not set yet)/i;

type DocBlock = { heading: boolean; ordered: boolean; listItem: boolean; text: string };
type DocPart = 'none' | 'method' | 'notes' | 'other';

/** The Doc's text blocks in order, without tables (ingredients live in BakeDesk's ingredient rows). */
function docBlocks(html: string): DocBlock[] {
  const body = html.replace(/<(style|script|head|table)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const lists: boolean[] = [];
  const blocks: DocBlock[] = [];
  for (const match of body.matchAll(/<(ol|ul)\b[^>]*>|<\/(ol|ul)>|<(h[1-6]|p|li)\b[^>]*>([\s\S]*?)<\/\3>/gi)) {
    if (match[1]) lists.push(match[1].toLowerCase() === 'ol');
    else if (match[2]) lists.pop();
    else {
      const tag = (match[3] ?? '').toLowerCase();
      const text = blockText(match[4] ?? '').replace(/[\u200b-\u200d\ufeff]/g, '').trim();
      if (text === '' || BAKEDESK_LINES.test(text)) continue;
      blocks.push({ heading: tag.startsWith('h'), listItem: tag === 'li', ordered: tag === 'li' && lists[lists.length - 1] === true, text });
    }
  }
  return blocks;
}

/** Which part a short label such as "Directions:" or "Baker's notes" starts, and any text after its colon. */
function labelPart(block: DocBlock): { part: DocPart; rest: string } | null {
  if (block.listItem) return null;
  const found = (
    [['method', METHOD_WORDS], ['notes', NOTES_WORDS], ['other', OTHER_WORDS]] as const
  ).map(([part, words]) => ({ part, match: words.exec(block.text) })).find((entry) => entry.match);
  if (!found?.match) return null;
  const after = block.text.slice(found.match[0].length);
  const colon = block.text.indexOf(':');
  const label = colon >= 0 ? block.text.slice(0, colon) : block.text;
  // A heading may say more ("Directions for the filling"); a plain line must be just the label, or the label and a colon.
  const isLabel = block.heading ? label.split(' ').length <= 6 : /^\s*(\([^)]*\)\s*)?(:|$)/.test(after);
  if (!isLabel) return null;
  return { part: found.part, rest: colon >= 0 ? block.text.slice(colon + 1).trim() : '' };
}

/**
 * The method and notes from a recipe Doc exported as HTML, as Method and Notes box text, for the baker to check
 * before saving (FB-11). Finds the parts by labels such as Method, Directions, Ingredients and Notes. Ingredients
 * are skipped because BakeDesk already keeps them as rows. With no Method label, numbered steps become the method
 * and other lines go to Notes, leaving out lines that start with an amount; `found` is then false.
 */
export function recipeFromDocHtml(html: string): { method: string; notes: string; found: boolean } {
  const blocks = docBlocks(html);
  let part: DocPart = 'none';
  let found = false;
  const method: RecipeSection[] = [];
  const notes: string[] = [];
  const addStep = (text: string) => {
    if (method.length === 0) method.push({ heading: '', steps: [] });
    method[method.length - 1]?.steps.push(text);
  };
  for (const block of blocks) {
    const label = labelPart(block);
    if (label) {
      part = label.part;
      found ||= part === 'method';
      if (label.rest && part === 'method') addStep(label.rest);
      if (label.rest && part === 'notes') notes.push(label.rest);
    } else if (part === 'method' && block.heading) {
      method.push({ heading: block.text, steps: [] });
    } else if (part === 'method') {
      addStep(block.text);
    } else if (part === 'notes') {
      notes.push(block.text);
    }
  }
  if (found) return { method: methodText(method), notes: notes.join('\n'), found: true };
  // No Method label: guess from the layout, keeping notes already found under a Notes label.
  const guessed: string[] = [];
  const extra: string[] = [];
  part = 'none';
  blocks.forEach((block, index) => {
    const label = labelPart(block);
    if (label) { part = label.part; return; }
    if (part === 'other' || part === 'notes') return;
    if (block.ordered) guessed.push(block.text);
    else if (index > 0 && !QUANTITY_LINE.test(block.text)) extra.push(block.text);
  });
  return { method: guessed.join('\n'), notes: [...extra, ...notes].join('\n'), found: false };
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
