import { describe, expect, it } from 'vitest';
import type { PublicGood } from '../logic/storefrontContracts';
import { addToCart, addToDropCart, cartDrop, cartEstimate, cartLines, changeQty, qtyRules, removeFromCart, snapQty, type CartItem } from './cart';

const good = (overrides: Partial<PublicGood>): PublicGood => ({
  goodId: 'g',
  name: 'Good',
  categoryId: '',
  priceType: 'fixed',
  price: 1000,
  unitLabel: '',
  minQty: null,
  maxQty: null,
  qtyStep: null,
  options: [],
  availableDates: [],
  availableWeekdays: [],
  stockMode: 'none',
  description: '',
  allergens: '',
  imageUrl: '',
  featured: false,
  allowInspirationPhotos: false,
  stockLeft: null,
  dailyStock: null,
  tagIds: [],
  ingredients: [],
  ...overrides,
});

const cookie = good({
  goodId: 'cookie',
  name: 'Cookies',
  price: 1800,
  options: [{ name: 'Flavor', required: true, choices: [{ label: 'Plain', priceChange: 0 }, { label: 'Fancy', priceChange: 200 }] }],
});
const cake = good({ goodId: 'cake', name: 'Cake', priceType: 'variable', price: 4000 });
const item = (overrides: Partial<CartItem>): CartItem => ({ goodId: 'cookie', choices: { Flavor: 'Plain' }, qty: 1, itemNote: '', ...overrides });

describe('qtyRules', () => {
  it('starts at the minimum and steps by the step', () => {
    expect(qtyRules(good({ minQty: 6, qtyStep: 6, maxQty: 48 }))).toEqual({ min: 6, step: 6, max: 48 });
  });

  it('starts at one step when there is no minimum, and has no top by default', () => {
    expect(qtyRules(good({ qtyStep: 12 }))).toEqual({ min: 12, step: 12, max: null });
    expect(qtyRules(good({}))).toEqual({ min: 1, step: 1, max: null });
  });

  it('caps the top at the stock left, keeping to the step', () => {
    expect(qtyRules(good({ minQty: 2, qtyStep: 2, maxQty: 20, stockLeft: 7 }))).toEqual({ min: 2, step: 2, max: 6 });
  });
});

describe('snapQty', () => {
  const rules = { min: 6, step: 6, max: 48 };
  it('rounds a typed amount to the nearest allowed step, inside the range', () => {
    expect(snapQty(14, rules)).toBe(12);
    expect(snapQty(16, rules)).toBe(18);
    expect(snapQty(1, rules)).toBe(6);
    expect(snapQty(100, rules)).toBe(48);
    expect(snapQty(Number.NaN, rules)).toBe(6);
    expect(snapQty(500, { min: 1, step: 1, max: null })).toBe(500);
  });
});

describe('addToCart', () => {
  it('adds to the quantity when the same good and options are already in the request', () => {
    const cart = addToCart([item({ qty: 2, itemNote: 'Box them' })], item({ qty: 1, itemNote: 'Thanks' }));
    expect(cart).toEqual([item({ qty: 3, itemNote: 'Box them; Thanks' })]);
  });

  it('keeps a different option as its own line', () => {
    const cart = addToCart([item({})], item({ choices: { Flavor: 'Fancy' } }));
    expect(cart).toHaveLength(2);
  });

  it('does not repeat a note that is already there', () => {
    expect(addToCart([item({ itemNote: 'Box them' })], item({ itemNote: 'Box them' }))[0]!.itemNote).toBe('Box them');
  });
});

describe('changeQty and removeFromCart', () => {
  it('changes or removes one line by its place in the list', () => {
    const cart = [item({}), item({ goodId: 'cake', choices: {} })];
    expect(changeQty(cart, 1, 4)[1]!.qty).toBe(4);
    expect(removeFromCart(cart, 0)).toEqual([cart[1]]);
  });
});

describe('cartLines and cartEstimate', () => {
  it('prices each line with its options and drops goods no longer on the menu', () => {
    const cart = [item({ choices: { Flavor: 'Fancy' }, qty: 2 }), item({ goodId: 'gone' })];
    const lines = cartLines(cart, [cookie]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ index: 0, name: 'Cookies', variant: 'Flavor: Fancy', unitPrice: 2000, lineTotal: 4000 });
  });

  it('adds up the priced lines and says when the baker must price some', () => {
    const lines = cartLines([item({ qty: 2 }), item({ goodId: 'cake', choices: {} })], [cookie, cake]);
    expect(cartEstimate(lines)).toEqual({ count: 3, total: 3600, needsBaker: true });
    expect(cartEstimate(lines.slice(0, 1))).toEqual({ count: 2, total: 3600, needsBaker: false });
  });
});

describe('the drop order (BK-02)', () => {
  const drop = (dropId: string, goodIds: string[]) => ({
    dropId, name: dropId, message: '', state: 'open' as const, opensOn: '2026-11-28', closesOn: '2026-12-05', pickupDate: '2026-12-07', photoUrl: '', featured: [],
    goods: goodIds.map((goodId) => good({ goodId })),
  });
  const drops = [drop('d1', ['g1', 'g2']), drop('d2', ['g3'])];
  const item = (goodId: string): CartItem => ({ goodId, choices: {}, qty: 1, itemNote: '' });

  it('belongs to the drop of the goods in it', () => {
    expect(cartDrop(drops, [item('g2')])?.dropId).toBe('d1');
    expect(cartDrop(drops, [])).toBeNull();
    expect(cartDrop(drops, [item('gone')])).toBeNull();
  });

  it('starts over when a good from another drop is added, since one order fits one drop', () => {
    expect(addToDropCart(drops, [item('g1')], item('g2'))).toHaveLength(2);
    expect(addToDropCart(drops, [item('g1')], item('g3'))).toEqual([item('g3')]);
  });
});
