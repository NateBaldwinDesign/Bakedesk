import { describe, expect, it } from 'vitest';
import { invoiceCopyPath, invoiceCopyUrl } from './invoiceCopy';

const TOKEN = 'a'.repeat(32);

describe('invoice copy addresses (FB-07)', () => {
  it('builds the copy path and address from a valid link code and project', () => {
    expect(invoiceCopyPath(TOKEN)).toBe(`invoices/${TOKEN}`);
    expect(invoiceCopyUrl('bakedesk-374e2', TOKEN)).toBe(
      `https://firestore.googleapis.com/v1/projects/bakedesk-374e2/databases/(default)/documents/invoices/${TOKEN}`,
    );
  });

  it('refuses anything that could point somewhere else', () => {
    expect(() => invoiceCopyPath('short')).toThrow();
    expect(() => invoiceCopyPath(`${TOKEN}/../storefront`)).toThrow();
    expect(() => invoiceCopyUrl('Bad_Project', TOKEN)).toThrow();
  });
});
