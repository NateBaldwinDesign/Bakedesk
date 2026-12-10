import { describe, expect, it } from 'vitest';
import type { PublicGood } from '../logic/storefrontContracts';
import { addOnSoldOut, addToCart, addToDropCart, cartDrop, cartEstimate, cartLines, cartSchema, changeQty, qtyRules, removeFromCart, snapQty, withOfferedAddOns, type CartItem } from './cart';

const good = (overrides: Partial<PublicGood>): PublicGood => ({
  addOns: [], goodId: 'g',
  name: 'Good',
  categoryId: '',
  priceType: 'fixed',
  price: 1000,
  unitLabel: '',
  minQty: null,
  maxQty: null,
  qtyStep: null,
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
  boxContents: [],
  comingSoon: false,
  inBoxes: [],
  ...overrides,
});

const cookie = good({ goodId: 'cookie', name: 'Cookies', price: 1800 });
const cake = good({ goodId: 'cake', name: 'Cake', priceType: 'variable', price: 4000 });
const item = (overrides: Partial<CartItem>): CartItem => ({ goodId: 'cookie', qty: 1, itemNote: '', ...overrides });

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
  it('keeps different options separate and merges only matching options and add-ons', () => {
    const round = item({ option: 'Round', addOnIds: ['gift'] });
    const square = item({ option: 'Square', addOnIds: ['gift'] });
    expect(addToCart([round], square)).toEqual([round, square]);
    expect(addToCart([round], { ...round, qty: 2 })).toEqual([{ ...round, qty: 3 }]);
    const restored = cartSchema.parse([round, square]);
    const lines = cartLines(restored, [{ ...cookie, options: ['Round', 'Square'] }]);
    expect(lines.map((line) => [line.name, line.unitPrice])).toEqual([['Cookies (Round)', 1800], ['Cookies (Square)', 1800]]);
  });

  it('adds to the quantity when the same good is already in the request', () => {
    const cart = addToCart([item({ qty: 2, itemNote: 'Box them' })], item({ qty: 1, itemNote: 'Thanks' }));
    expect(cart).toEqual([item({ qty: 3, itemNote: 'Box them; Thanks' })]);
  });

  it('reads a saved request from before options were removed, dropping its choices (D-093)', () => {
    const saved = cartSchema.parse([{ goodId: 'cookie', choices: { Flavor: 'Fancy' }, qty: 1, itemNote: '' }]);
    expect(addToCart(saved, item({}))).toEqual([item({ qty: 2 })]);
  });

  it('does not repeat a note that is already there', () => {
    expect(addToCart([item({ itemNote: 'Box them' })], item({ itemNote: 'Box them' }))[0]!.itemNote).toBe('Box them');
  });
});

describe('changeQty and removeFromCart', () => {
  it('changes or removes one line by its place in the list', () => {
    const cart = [item({}), item({ goodId: 'cake' })];
    expect(changeQty(cart, 1, 4)[1]!.qty).toBe(4);
    expect(removeFromCart(cart, 0)).toEqual([cart[1]]);
  });
});

describe('cartLines and cartEstimate', () => {
  it('prices each line and drops goods no longer on the menu', () => {
    const cart = [item({ qty: 2 }), item({ goodId: 'gone' })];
    const lines = cartLines(cart, [cookie]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ index: 0, name: 'Cookies', unitPrice: 1800, lineTotal: 3600 });
  });

  it('adds up the priced lines and says when the baker must price some', () => {
    const lines = cartLines([item({ qty: 2 }), item({ goodId: 'cake' })], [cookie, cake]);
    expect(cartEstimate(lines)).toEqual({ count: 3, total: 3600, needsBaker: true });
    expect(cartEstimate(lines.slice(0, 1))).toEqual({ count: 2, total: 3600, needsBaker: false });
  });
});

describe('the drop order (BK-02)', () => {
  const drop = (dropId: string, goodIds: string[]) => ({
    dropId, name: dropId, message: '', state: 'open' as const, opensOn: '2026-11-28', closesOn: '2026-12-05', pickupDate: '2026-12-07', photoUrl: '', featured: [], theme: null,
    goods: goodIds.map((goodId) => good({ goodId })),
  });
  const drops = [drop('d1', ['g1', 'g2']), drop('d2', ['g3'])];
  const item = (goodId: string): CartItem => ({ goodId, qty: 1, itemNote: '' });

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

describe('add-ons on cart lines (ADDON-01)', () => {
  const giftBox = { addOnId: 'gift', name: 'Gift box', description: '', price: 200, imageUrl: '', tagIds: [], stockLeft: null, dailyStock: null, included: false };
  const ribbon = { ...giftBox, addOnId: 'ribbon', name: 'Ribbon', price: 0 };
  const cookies = good({ goodId: 'c', name: 'Cookie box', price: 1500, addOns: [giftBox, ribbon] });

  it('reads carts saved before add-ons as having none', () => {
    expect(cartSchema.parse([{ goodId: 'c', qty: 1, itemNote: '' }])).toEqual([{ goodId: 'c', qty: 1, itemNote: '' }]);
  });

  it('keeps the same good with different add-ons on separate lines', () => {
    const one = addToCart([], { goodId: 'c', qty: 1, itemNote: '', addOnIds: ['gift'] });
    expect(addToCart(one, { goodId: 'c', qty: 2, itemNote: '' })).toHaveLength(2);
    expect(addToCart(one, { goodId: 'c', qty: 2, itemNote: '', addOnIds: ['gift'] })).toEqual([{ goodId: 'c', qty: 3, itemNote: '', addOnIds: ['gift'] }]);
  });

  it('prices add-ons for every one ordered, and counts only goods', () => {
    const lines = cartLines([{ goodId: 'c', qty: 3, itemNote: '', addOnIds: ['gift', 'ribbon', 'gone'] }], [cookies]);
    expect(lines[0]?.addOns).toEqual([
      { addOnId: 'gift', name: 'Gift box', unitPrice: 200, lineTotal: 600 },
      { addOnId: 'ribbon', name: 'Ribbon', unitPrice: 0, lineTotal: 0 },
    ]);
    expect(cartEstimate(lines)).toEqual({ count: 3, total: 5100, needsBaker: false });
  });

  it('drops add-ons the good no longer offers before sending', () => {
    expect(withOfferedAddOns([{ goodId: 'c', qty: 1, itemNote: '', addOnIds: ['gone', 'gift'] }], [cookies])).toEqual([
      { goodId: 'c', qty: 1, itemNote: '', addOnIds: ['gift'] },
    ]);
  });

  it('adds a free gift to every line of its good, whether or not it was ticked, unless it has run out (ADDON-02)', () => {
    const ornament = { ...giftBox, addOnId: 'orn', name: 'Ornament', price: 0, included: true };
    const box = good({ goodId: 'b', name: 'Holiday box', price: 3000, addOns: [giftBox, ornament] });
    const lines = cartLines([{ goodId: 'b', qty: 2, itemNote: '', addOnIds: ['gift'] }, { goodId: 'b', qty: 1, itemNote: '' }], [box]);
    expect(lines[0]?.addOns).toEqual([
      { addOnId: 'gift', name: 'Gift box', unitPrice: 200, lineTotal: 400 },
      { addOnId: 'orn', name: 'Ornament', unitPrice: 0, lineTotal: 0, included: true },
    ]);
    expect(lines[1]?.addOns).toEqual([{ addOnId: 'orn', name: 'Ornament', unitPrice: 0, lineTotal: 0, included: true }]);
    const soldOut = good({ goodId: 'b', name: 'Holiday box', price: 3000, addOns: [{ ...ornament, stockLeft: 0 }] });
    expect(cartLines([{ goodId: 'b', qty: 1, itemNote: '', addOnIds: ['orn'] }], [soldOut])[0]?.addOns).toEqual([]);
  });

  it('says an add-on is sold out when none are left', () => {
    expect(addOnSoldOut({ ...giftBox, stockLeft: 0 })).toBe(true);
    expect(addOnSoldOut({ ...giftBox, dailyStock: 0 })).toBe(true);
    expect(addOnSoldOut({ ...giftBox, stockLeft: 2 })).toBe(false);
  });
});
