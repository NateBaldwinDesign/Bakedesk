import { describe, expect, it } from 'vitest';
import { isFirebaseProjectId, publishedMenuBody, publishedMenuUrl, readPublishedMenu } from './publishedMenu';

describe('published menu address (STORE-FAST-01)', () => {
  it('accepts only real Firebase project IDs', () => {
    expect(isFirebaseProjectId('annathan-farms-shop')).toBe(true);
    expect(isFirebaseProjectId('shop-12a4f')).toBe(true);
    for (const bad of ['', 'Shop-Upper', '1starts-with-digit', 'ends-with-', 'short', 'a'.repeat(31), 'evil.com/x', 'a b c d e f']) {
      expect(isFirebaseProjectId(bad)).toBe(false);
    }
  });

  it('builds the one public Firestore document address, and refuses anything else', () => {
    expect(publishedMenuUrl('annathan-farms-shop')).toBe(
      'https://firestore.googleapis.com/v1/projects/annathan-farms-shop/databases/(default)/documents/storefront/current',
    );
    expect(() => publishedMenuUrl('evil.com/x')).toThrow();
  });
});

describe('published menu document (STORE-FAST-01)', () => {
  it('reads back what the shop script writes', () => {
    const body = publishedMenuBody('{"shop":1}', new Date('2026-12-04T17:00:00Z'));
    expect(readPublishedMenu(JSON.parse(body))).toEqual({ publishedAt: Date.parse('2026-12-04T17:00:00Z'), dataJson: '{"shop":1}' });
  });

  it.each([null, 'text', {}, { fields: null }, { fields: { data: { stringValue: '{}' } } }, { fields: { data: { integerValue: 1 }, publishedAt: { stringValue: '2026-12-04T17:00:00Z' } } }, { fields: { data: { stringValue: '{}' }, publishedAt: { stringValue: 'not a date' } } }])(
    'ignores an answer that is not a published menu: %j',
    (raw) => {
      expect(readPublishedMenu(raw)).toBeNull();
    },
  );
});
