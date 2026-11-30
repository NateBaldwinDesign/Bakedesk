/** Recipe helpers shared by the admin app and the shop script: scaling amounts and the starter recipe Doc. */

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

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The starter Doc: Drive turns this HTML into a Google Doc the baker then edits freely. */
export function recipeDocHtml(recipe: { name: string; yieldQty: number | null; yieldUnit: string; ingredients: RecipeLine[] }) {
  const name = escapeHtml(recipe.name);
  const yieldText = [formatQty(recipe.yieldQty), recipe.yieldUnit].filter(Boolean).map(escapeHtml).join(' ');
  const rows = recipe.ingredients
    .map((line) => `<tr><td>${escapeHtml(line.ingredient)}</td><td>${formatQty(line.qty)}</td><td>${escapeHtml(line.unit)}</td><td>${escapeHtml(line.note)}</td></tr>`)
    .join('');
  const table = rows
    ? `<p>A snapshot of the ingredients in BakeDesk when this Doc was made. Change them in BakeDesk.</p><table><tr><th>Ingredient</th><th>Amount</th><th>Unit</th><th>Note</th></tr>${rows}</table>`
    : '<p>Add the ingredients in BakeDesk.</p>';
  return [
    `<html><head><meta charset="utf-8"><title>Recipe: ${name}</title></head><body>`,
    `<h1>${name}</h1>`,
    `<h2>Yield</h2><p>${yieldText || 'Not set yet'}</p>`,
    `<h2>Ingredients</h2>${table}`,
    '<h2>Method</h2><p>Write the steps here.</p>',
    '<h2>Notes</h2><p></p>',
    '</body></html>',
  ].join('');
}
