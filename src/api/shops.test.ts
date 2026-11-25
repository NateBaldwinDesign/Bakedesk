import { describe, expect, it } from 'vitest';
import { readString, writeString } from '../storage';
import {
  connectShop,
  disconnectShop,
  parseShopId,
  reloadShops,
  setActiveShop,
  shopsStore,
  shopUrl,
} from './shops';

const ID_A = `AKfycb${'a'.repeat(60)}`;
const ID_B = `AKfycb${'b'.repeat(60)}`;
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

describe('connected shops', () => {
  it('adds a shop, makes it active and saves it', () => {
    connectShop(ID_A, 'Crumb & Co', new Date('2026-11-24T12:00:00Z'));
    expect(shopsStore.getState()).toEqual({
      shops: [{ id: ID_A, name: 'Crumb & Co', addedAt: '2026-11-24T12:00:00.000Z' }],
      activeId: ID_A,
    });
    reloadShops();
    expect(shopsStore.getState().activeId).toBe(ID_A);
  });

  it('renames a shop that is already connected instead of adding it twice', () => {
    connectShop(ID_A, 'Old name');
    connectShop(ID_A, 'New name');
    expect(shopsStore.getState().shops.map((s) => s.name)).toEqual(['New name']);
  });

  it('switches between shops and ignores unknown IDs', () => {
    connectShop(ID_A, 'A');
    connectShop(ID_B, 'B');
    setActiveShop(ID_A);
    expect(shopsStore.getState().activeId).toBe(ID_A);
    setActiveShop(`AKfycb${'z'.repeat(60)}`);
    expect(shopsStore.getState().activeId).toBe(ID_A);
  });

  it('picks another shop when the active one is removed', () => {
    connectShop(ID_A, 'A');
    connectShop(ID_B, 'B');
    disconnectShop(ID_B);
    expect(shopsStore.getState()).toMatchObject({ activeId: ID_A, shops: [{ id: ID_A }] });
    disconnectShop(ID_A);
    expect(shopsStore.getState()).toEqual({ shops: [], activeId: null });
  });

  it('starts empty when the saved list is damaged or holds a bad ID', () => {
    writeString('shops', '{not json');
    reloadShops();
    expect(shopsStore.getState()).toEqual({ shops: [], activeId: null });

    writeString('shops', JSON.stringify({ shops: [{ id: 'https://evil.example', name: 'x', addedAt: '' }], activeId: null }));
    reloadShops();
    expect(shopsStore.getState().shops).toEqual([]);
    expect(readString('shops')).not.toBeNull();
  });
});
