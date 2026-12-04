/** Synthetic recipe only; real recipe batches must never enter the repository. */
export const recipeBatchFixture = () => ({
  version: 1 as const,
  batchId: 'test-batch',
  recipes: [{
    key: 'test-cookie',
    approved: true as const,
    name: 'Test cookie',
    sources: ['synthetic-page.jpg'],
    attribution: 'Synthetic test recipe',
    yieldQty: 12,
    yieldUnit: 'cookies',
    yieldText: '12 cookies',
    ingredients: [{
      ingredient: 'Unsalted butter',
      qty: 113,
      unit: 'g',
      note: 'Dough; softened; alternate: 1/2 cup',
      source: 'synthetic-page.jpg: dough: 113 g unsalted butter (1/2 cup), softened',
    }],
    method: [{ heading: 'Dough', steps: ['Mix the ingredients.', 'Bake until set.'] }],
    notes: ['Keep covered.'],
    acceptedGaps: [],
  }],
});
