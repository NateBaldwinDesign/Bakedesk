import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { recipeBatchFixture } from '../tests/fixtures/recipeImport';
import { prepareRecipeImport, prepareRecipeRecovery, reviewRecipeCandidates } from './prepare-recipe-import';

describe('the private recipe batch file', () => {
  it('pins both functions to the independently confirmed destination without a copy-from-preview placeholder', () => {
    const batch = recipeBatchFixture();
    const code = prepareRecipeImport(batch, 'new-shop-sheet');
    const sandbox = runInNewContext(`${code}\n({previewRecipeImportBatch, applyRecipeImportBatch})`, {
      importRecipeBatch: (payload: unknown) => payload,
    }) as { previewRecipeImportBatch(): unknown; applyRecipeImportBatch(): unknown };
    expect(sandbox.previewRecipeImportBatch()).toEqual({ mode: 'preview', expectedSheetId: 'new-shop-sheet', batch });
    expect(sandbox.applyRecipeImportBatch()).toEqual({ mode: 'apply', expectedSheetId: 'new-shop-sheet', batch });
    expect(code).not.toContain('PASTE_SHEET_ID_FROM_PREVIEW');
    for (const invalid of ['   ', 'new\nsheet', 'new\u2028sheet']) {
      expect(() => prepareRecipeImport(batch, invalid)).toThrow();
    }
  });

  it('generates separate recovery functions with the exact existing destination and IDs', () => {
    const request = {
      mode: 'recover-preview', expectedSheetId: 'synthetic-sheet', batch: recipeBatchFixture(),
      records: [{ key: 'test-cookie', goodId: 'existing-good', docId: 'existing-doc' }],
    };
    const sandbox = runInNewContext(`${prepareRecipeRecovery(request)}\n({previewRecipeRecovery, applyRecipeRecovery})`, {
      importRecipeBatch: (payload: unknown) => payload,
    }) as { previewRecipeRecovery(): unknown; applyRecipeRecovery(): unknown };
    expect(sandbox.previewRecipeRecovery()).toEqual(request);
    expect(sandbox.applyRecipeRecovery()).toEqual({ ...request, mode: 'recover-apply' });
    expect(() => prepareRecipeRecovery({ ...request, records: [] })).toThrow();
    expect(() => prepareRecipeRecovery({ ...request, records: [{ ...request.records[0], key: 'wrong-recipe' }] })).toThrow();
    expect(() => prepareRecipeRecovery({ ...request, mode: 'apply' })).toThrow();
  });
  it('renders an unapproved review without making it runnable or hiding its source readings', () => {
    const batch = recipeBatchFixture();
    const review = reviewRecipeCandidates({ ...batch, recipes: [{ ...batch.recipes[0], approved: false }] });
    expect(review).toContain('Not approved');
    expect(review).toContain('113');
    expect(review).toContain('alternate: 1/2 cup');
    expect(review).toContain('synthetic-page.jpg: dough:');
    expect(review).toContain('Sale settings and allergens still need owner review');
    expect(review).toMatch(/\| # \| Ingredient .* \|\n\| --- \|.*\n\| 1 \| Unsalted butter/);
  });

  it('serializes recipe text as data, and defaults to a separate no-write preview', () => {
    const batch = recipeBatchFixture();
    batch.recipes[0]!.method[0]!.steps = ['Quotes " \' ` ${notCode}\n</script>\u2028next'];
    const requests: unknown[] = [];
    const scope = { importRecipeBatch: (request: unknown) => { requests.push(request); return request; } };
    const sandbox = runInNewContext(`${prepareRecipeImport(batch)}\n({previewRecipeImportBatch, applyRecipeImportBatch})`, scope) as {
      previewRecipeImportBatch(): unknown;
      applyRecipeImportBatch(): unknown;
    };
    expect(sandbox.previewRecipeImportBatch()).toEqual({ mode: 'preview', batch });
    expect(sandbox.applyRecipeImportBatch()).toEqual({ mode: 'apply', expectedSheetId: 'PASTE_SHEET_ID_FROM_PREVIEW', batch });
    expect(requests).toHaveLength(2);
  });

  it('refuses unapproved or unexpected fields instead of producing runnable code', () => {
    const batch = recipeBatchFixture();
    expect(() => prepareRecipeImport({ ...batch, recipes: [{ ...batch.recipes[0], approved: false }] })).toThrow();
    expect(() => prepareRecipeImport({ ...batch, token: 'not-allowed' })).toThrow();
  });

  it('makes an explicitly approved publication choice visible in the review and generated batch', () => {
    const batch = { ...recipeBatchFixture(), publish: true };
    expect(reviewRecipeCandidates(batch)).toContain('Active on the storefront');
    const script = runInNewContext(`${prepareRecipeImport(batch)}\nreviewedRecipeBatchData_()`) as unknown;
    expect(script).toEqual(batch);
  });
});
