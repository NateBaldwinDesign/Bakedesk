/** Validates a reviewed private batch and generates editor-only preview/apply functions. */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recipeCandidateBatchSchema, recipeImportBatchSchema, recipeImportRequestSchema, recipeImportSheetIdSchema } from '../src/logic/recipeImport';

const markdown = (text: string) => text.replace(/[\\`*_[\]<>|]/g, '\\$&').replace(/\s*\n\s*/g, ' / ');
const jsonLiteral = (input: unknown) => JSON.stringify(JSON.stringify(input)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export function reviewRecipeCandidates(input: unknown): string {
  const batch = recipeCandidateBatchSchema.parse(input);
  return [
    '# Recipe image review',
    `Batch: ${batch.batchId}. ${batch.recipes.length} recipes. No Google data has been changed.`,
    `${batch.publish ? 'Publication requested: Goods will become Active on the storefront only after the whole import verifies. Recipe Docs stay private.' : 'All saved Goods will remain Hidden.'} Sale settings and allergens still need owner review. Approval of the implementation is not approval of these recipe readings.`,
    ...batch.recipes.flatMap((recipe) => [
      `## ${markdown(recipe.name)}`,
      `Key: ${recipe.key}. **${recipe.approved ? 'Approved' : 'Not approved'}**. Images: ${recipe.sources.map(markdown).join(', ')}.`,
      `Printed yield: ${markdown(recipe.yieldText) || 'Not shown'}. Stored numeric yield: ${recipe.yieldQty ?? 'unset'} ${markdown(recipe.yieldUnit)}.`,
      `Attribution: ${markdown(recipe.attribution) || 'Not shown'}.`,
      [
        '| # | Ingredient | Quantity | Unit | Section / preparation / alternate measure |',
        '| --- | --- | --- | --- | --- |',
        ...recipe.ingredients.map((line, index) => `| ${index + 1} | ${markdown(line.ingredient)} | ${line.qty ?? 'unset'} | ${markdown(line.unit)} | ${markdown(line.note)} |`),
      ].join('\n'),
      '### Source readings',
      recipe.ingredients.map((line, index) => `${index + 1}. ${markdown(line.source)}`).join('\n'),
      '### Method',
      ...recipe.method.flatMap((section) => [`**${markdown(section.heading)}**`, section.steps.map((step, index) => `${index + 1}. ${markdown(step)}`).join('\n')]),
      '### Notes and questions',
      recipe.notes.map((note) => `- ${markdown(note)}`).join('\n'),
      recipe.acceptedGaps.map((gap) => `- Explicitly accepted gap: ${markdown(gap)}`).join('\n'),
    ]),
    '',
  ].join('\n\n');
}

export function prepareRecipeImport(input: unknown, expectedSheetId?: string): string {
  const batch = recipeImportBatchSchema.parse(input);
  const destination = expectedSheetId === undefined ? undefined : recipeImportSheetIdSchema.parse(expectedSheetId);
  const previewTarget = destination === undefined ? '' : `expectedSheetId: ${JSON.stringify(destination)}, `;
  return [
    '// Private recipe data. Paste into a SEPARATE Apps Script file. Never commit or publish this file.',
    destination === undefined
      ? '// First Run previewRecipeImportBatch. Copy its sheetId below, then Run applyRecipeImportBatch.'
      : `// Owner-confirmed destination: ${JSON.stringify(destination)}. Both functions refuse a different spreadsheet.`,
    '// Remove this temporary file after reconciling the result, before deploying the shop script again.',
    `function reviewedRecipeBatchData_() { return JSON.parse(${jsonLiteral(batch)}); }`,
    `function previewRecipeImportBatch() { return importRecipeBatch({mode: "preview", ${previewTarget}batch: reviewedRecipeBatchData_()}); }`,
    `function applyRecipeImportBatch() { return importRecipeBatch({mode: "apply", expectedSheetId: ${JSON.stringify(destination ?? 'PASTE_SHEET_ID_FROM_PREVIEW')}, batch: reviewedRecipeBatchData_()}); }`,
    '',
  ].join('\n');
}

export function prepareRecipeRecovery(input: unknown): string {
  const request = recipeImportRequestSchema.parse(input);
  if (request.mode !== 'recover-preview') throw new Error('Prepare recovery from a reviewed recover-preview request with the exact existing record IDs.');
  return [
    '// Private, explicitly approved recovery. Replace the old temporary RecipeBatch file with ALL of this code.',
    '// Run previewRecipeRecovery first. After checking its result, run applyRecipeRecovery ONCE.',
    '// Do not deploy while this private file is present. Never retry a stopped recovery.',
    `function reviewedRecipeRecoveryData_() { return JSON.parse(${jsonLiteral(request)}); }`,
    'function previewRecipeRecovery() { return importRecipeBatch(reviewedRecipeRecoveryData_()); }',
    'function applyRecipeRecovery() { var request = reviewedRecipeRecoveryData_(); request.mode = "recover-apply"; return importRecipeBatch(request); }',
    '',
  ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const review = args[0] === '--review';
  const recovery = args[0] === '--recover';
  const targeted = args[0] === '--sheet-id';
  const expectedSheetId = targeted ? args[1] : undefined;
  const [input, output] = args.slice(review || recovery ? 1 : targeted ? 2 : 0);
  if (!input || !output) throw new Error('Use: npx tsx tools/prepare-recipe-import.ts [--review | --recover | --sheet-id CONFIRMED_SHEET_ID] PRIVATE_BATCH.json PRIVATE_OUTPUT');
  const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
  const parent = realpathSync(dirname(resolve(output)));
  const pathFromRepo = relative(root, parent);
  if (pathFromRepo === '' || (!pathFromRepo.startsWith('../') && pathFromRepo !== '..')) {
    throw new Error('Save the private output outside the repository, such as in the session artifacts folder.');
  }
  const parsed: unknown = JSON.parse(readFileSync(input, 'utf8'));
  writeFileSync(output, review ? reviewRecipeCandidates(parsed) : recovery ? prepareRecipeRecovery(parsed) : prepareRecipeImport(parsed, expectedSheetId), { flag: 'wx', mode: 0o600 });
  console.log(review ? 'Validated candidates and created a private readable review. Nothing was sent to Google.' : 'Validated the approved batch and created a private preview/apply file. Nothing was sent to Google.');
}
