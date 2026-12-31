import { describe, expect, it } from 'vitest';
import { dropFormProblem, dropFormValues, dropPayload, newDropValues, staysEnded } from './dropForm';

describe('drop form (BK-02)', () => {
  it('starts a new drop opening today and closing the day before a pickup a week out', () => {
    expect(newDropValues('2026-11-30')).toMatchObject({ opensOn: '2026-11-30', closesOn: '2026-12-06', pickupDate: '2026-12-07', items: [] });
  });

  it('turns blank limits into none and numbers into whole numbers', () => {
    const values = { ...newDropValues('2026-11-30'), name: ' Holiday ', items: [{ goodId: 'g1', minQty: '2', maxQty: '', qty: '40', featured: true }] };
    expect(dropPayload('', values, false)).toMatchObject({
      dropId: '',
      name: 'Holiday',
      ended: false,
      goods: [{ goodId: 'g1', minQty: 2, maxQty: null, qty: 40, featured: true }],
    });
  });

  it('reads a saved drop back into the form', () => {
    const drop = { dropId: 'd1', name: 'Pies', message: 'Hi', pickupDate: '2026-12-07', opensOn: '2026-12-01', closesOn: '2026-12-05', goods: [{ goodId: 'g1', minQty: null, maxQty: 3, qty: null, featured: false }], ended: false, photoUrl: '', colors: null };
    expect(dropFormValues(drop).items).toEqual([{ goodId: 'g1', minQty: '', maxQty: '3', qty: '', featured: false }]);
  });

  it('uses the shop’s pickup instructions and delivery until the drop has its own (DELIVERY-01)', () => {
    const values = { ...newDropValues('2026-11-30'), name: 'Pies', items: [{ goodId: 'g1', minQty: '', maxQty: '', qty: '', featured: false }] };
    expect(dropPayload('', values, false)).toMatchObject({ ownPickupInstructions: false, delivery: 'shop', deliveryFee: null, deliveryLimit: null });
    const own = { ...values, ownPickupInstructions: true, delivery: 'offer' as const, deliveryFee: 0, deliveryLimit: 6, deliveryFrom: '15:00', deliveryUntil: '17:00' };
    // $0 is free delivery, not "use the shop's fee", and blank instructions of its own mean none.
    const payload = dropPayload('d1', own, false);
    expect(payload).toMatchObject({ ownPickupInstructions: true, pickupInstructions: '', delivery: 'offer', deliveryFee: 0, deliveryLimit: 6, deliveryFrom: '15:00', deliveryUntil: '17:00' });
    expect(dropPayload('d1', { ...own, deliveryFee: '4.35' }, false).deliveryFee).toBe(435);
    expect(dropFormValues({ ...payload, deliveryFee: 435, goods: [], photoUrl: '', colors: null } as unknown as Parameters<typeof dropFormValues>[0])).toMatchObject({ deliveryFee: 4.35, deliveryLimit: 6, ownPickupInstructions: true });
    expect(dropFormProblem(own)).toBeNull();
    expect(dropFormProblem({ ...own, deliveryUntil: '14:00' })).toBe('“Delivery until” has to be later than “Delivery from”.');
    expect(dropFormProblem({ ...own, deliveryLimit: 0 })).toMatch(/delivery limit/);
    expect(dropFormProblem({ ...own, deliveryFee: 501 })).toMatch(/delivery fee/);
  });

  it('explains what to fix before saving', () => {
    const values = newDropValues('2026-11-30');
    expect(dropFormProblem(values)).toBe('Give the drop a name.');
    expect(dropFormProblem({ ...values, name: 'Pies' })).toBe('Add at least one good.');
    const items = [{ goodId: 'g1', minQty: '5', maxQty: '2', qty: '', featured: false }];
    expect(dropFormProblem({ ...values, name: 'Pies', items })).toMatch(/most/);
    expect(dropFormProblem({ ...values, name: 'Pies', items: [{ goodId: 'g1', minQty: '', maxQty: '', qty: '', featured: false }], closesOn: '2026-12-08' })).toMatch(/pickup day/);
    expect(dropFormProblem({ ...values, name: 'Pies', items: [{ goodId: 'g1', minQty: '', maxQty: '', qty: '', featured: false }] })).toBeNull();
  });

  it('keeps a drop ended early only until its order dates change', () => {
    const drop = { dropId: 'd1', name: 'Pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-12-01', closesOn: '2026-12-05', goods: [], ended: true, photoUrl: '', colors: null };
    const values = dropFormValues(drop);
    expect(staysEnded(drop, values)).toBe(true);
    expect(staysEnded(drop, { ...values, name: 'New name' })).toBe(true);
    expect(staysEnded(drop, { ...values, closesOn: '2026-12-06' })).toBe(false);
    expect(staysEnded(drop, { ...values, opensOn: '2026-12-02' })).toBe(false);
    expect(staysEnded({ ...drop, ended: false }, values)).toBe(false);
    expect(staysEnded(undefined, values)).toBe(false);
  });
});

describe('drop colors in the form (DR-02)', () => {
  const ready = { ...newDropValues('2026-11-30'), name: 'Pies', items: [{ goodId: 'g1', minQty: '', maxQty: '', qty: '', featured: false }] };

  it('starts with the shop’s own colors and saves none', () => {
    expect(ready.colorsOn).toBe(false);
    expect(dropPayload('', { ...ready, accent: '#123456' }, false).colors).toBeNull();
  });

  it('saves the drop’s own colors when they’re turned on', () => {
    const values = { ...ready, colorsOn: true, accent: ' #2a6f4e ', tint: 'None', exactLight: true, exactDark: false };
    expect(dropPayload('', values, false).colors).toEqual({ accent: '#2A6F4E', tint: 'none', exactLight: true, exactDark: false, secondary: 'none' });
    expect(dropPayload('', { ...values, secondary: '#6e3b5c' }, false).colors).toMatchObject({ secondary: '#6E3B5C' });
    expect(dropPayload('', { ...values, accent: '#abc', tint: '#a37640' }, false).colors).toMatchObject({ accent: '#AABBCC', tint: '#A37640' });
  });

  it('reads saved colors back into the form', () => {
    const drop = { dropId: 'd1', name: 'Pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-12-01', closesOn: '2026-12-05', goods: [], ended: false, photoUrl: '', colors: { accent: '#2A6F4E', tint: 'none', exactLight: false, exactDark: true, secondary: 'none' } };
    expect(dropFormValues(drop)).toMatchObject({ colorsOn: true, accent: '#2A6F4E', tint: 'none', exactLight: false, exactDark: true, secondary: '' });
    expect(dropFormValues({ ...drop, colors: { ...drop.colors, secondary: '#6E3B5C' } }).secondary).toBe('#6E3B5C');
  });

  it('asks for readable colors only when they’re turned on', () => {
    expect(dropFormProblem({ ...ready, accent: 'red' })).toBeNull();
    expect(dropFormProblem({ ...ready, colorsOn: true, accent: 'red', tint: 'none' })).toMatch(/accent color/);
    expect(dropFormProblem({ ...ready, colorsOn: true, accent: '#2A6F4E', tint: 'warm' })).toMatch(/tint/);
    expect(dropFormProblem({ ...ready, colorsOn: true, accent: '#2A6F4E', tint: 'none' })).toBeNull();
    expect(dropFormProblem({ ...ready, colorsOn: true, accent: '#2A6F4E', tint: 'none', secondary: 'plum' })).toMatch(/secondary color/);
  });
});

describe('drop hero icons in the form (SF-HEROICONS-01)', () => {
  const ready = { ...newDropValues('2026-11-30'), name: 'Pies', items: [{ goodId: 'g1', minQty: '', maxQty: '', qty: '', featured: false }] };
  const drop = { dropId: 'd1', name: 'Pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-12-01', closesOn: '2026-12-05', goods: [], ended: false, photoUrl: '', colors: null };

  it('uses the shop’s icons until the baker turns the drop’s own on', () => {
    expect(ready.heroIconsOn).toBe(false);
    expect(dropPayload('', { ...ready, heroIcons: ['star', 'star', 'star'] }, false).heroIcons).toBeNull();
    expect(dropPayload('', { ...ready, heroIconsOn: true, heroIcons: ['star', 'heart', 'star'] }, false).heroIcons).toEqual(['star', 'heart', 'star']);
  });

  it('reads saved icons back into the form', () => {
    expect(dropFormValues({ ...drop, heroIcons: ['pumpkin-scary', 'leaf', 'pumpkin-scary'] })).toMatchObject({ heroIconsOn: true, heroIcons: ['pumpkin-scary', 'leaf', 'pumpkin-scary'] });
    expect(dropFormValues({ ...drop, heroIcons: null })).toMatchObject({ heroIconsOn: false, heroIcons: ['apple', 'wheat', 'carrot'] });
  });
});
