import { beforeEach, describe, expect, it } from 'vitest';
import { analyticsItem, GOOGLE_TAG_INIT_ID, GOOGLE_TAG_SRC, loadGoogleTag, trackEcommerce } from './analytics';

beforeEach(() => {
  document.head.querySelectorAll(`script[src="${GOOGLE_TAG_SRC}"], #${GOOGLE_TAG_INIT_ID}`).forEach((script) => script.remove());
  delete window.dataLayer;
});

describe('Google tag (D-206)', () => {
  it('adds the tag and starts the container only once', () => {
    loadGoogleTag();
    loadGoogleTag();
    expect(document.head.querySelectorAll(`script[src="${GOOGLE_TAG_SRC}"]`)).toHaveLength(1);
    expect(window.dataLayer?.filter((entry) => (entry as { event?: string }).event === 'gtm.js')).toHaveLength(1);
  });

  it('sends ecommerce events in dollars, clearing the previous one first', () => {
    trackEcommerce('purchase', { items: [analyticsItem({ good: { goodId: 'g1', name: 'Scone' }, qty: 2, unitPrice: 450, option: 'Lemon' })], valueCents: 900, transactionId: '1042' });
    expect(window.dataLayer).toEqual([
      { ecommerce: null },
      {
        event: 'purchase',
        ecommerce: {
          currency: 'USD',
          value: 9,
          transaction_id: '1042',
          items: [{ item_id: 'g1', item_name: 'Scone', item_variant: 'Lemon', price: 4.5, quantity: 2 }],
        },
      },
    ]);
  });

  it('leaves out a price the baker sets', () => {
    expect(analyticsItem({ good: { goodId: 'g2', name: 'Custom cake' }, qty: 1, unitPrice: null })).toEqual({ item_id: 'g2', item_name: 'Custom cake', quantity: 1 });
  });
});
