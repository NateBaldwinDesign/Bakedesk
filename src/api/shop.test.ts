import { describe, expect, it } from 'vitest';
import { parseShopId, shopUrl } from './shop';

const ID_A = `AKfycb${'a'.repeat(60)}`;
const url = (id: string) => `https://script.google.com/macros/s/${id}/exec`;

describe('parseShopId', () => {
  it.each([
    ['a pasted web app link', url(ID_A), ID_A],
    ['a link with spaces around it', `  ${url(ID_A)}\n`, ID_A],
    ['a link with a trailing slash or query', `${url(ID_A)}/?action=ping`, ID_A],
    ['a bare deployment ID', ID_A, ID_A],
  ])('accepts %s', (_name, input, expected) => {
    expect(parseShopId(input)).toBe(expected);
  });

  it.each([
    ['another host', `https://script.evil.example/macros/s/${ID_A}/exec`],
    ['plain http', url(ID_A).replace('https', 'http')],
    ['the test deployment', url(ID_A).replace('/exec', '/dev')],
    ['an ID that is not a deployment', 'hello-world'],
    ['an ID with a path in it', `${ID_A}/../x`],
    ['an empty string', ''],
  ])('rejects %s', (_name, input) => {
    expect(parseShopId(input)).toBeNull();
  });
});

describe('shopUrl', () => {
  it('builds the only URL the app calls for a shop', () => {
    expect(shopUrl(ID_A)).toBe(url(ID_A));
  });

  it('refuses anything that is not a shop ID', () => {
    expect(() => shopUrl('https://example.com')).toThrow();
  });
});
