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
    const drop = { dropId: 'd1', name: 'Pies', message: 'Hi', pickupDate: '2026-12-07', opensOn: '2026-12-01', closesOn: '2026-12-05', goods: [{ goodId: 'g1', minQty: null, maxQty: 3, qty: null, featured: false }], ended: false, photoUrl: '' };
    expect(dropFormValues(drop).items).toEqual([{ goodId: 'g1', minQty: '', maxQty: '3', qty: '', featured: false }]);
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
    const drop = { dropId: 'd1', name: 'Pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-12-01', closesOn: '2026-12-05', goods: [], ended: true, photoUrl: '' };
    const values = dropFormValues(drop);
    expect(staysEnded(drop, values)).toBe(true);
    expect(staysEnded(drop, { ...values, name: 'New name' })).toBe(true);
    expect(staysEnded(drop, { ...values, closesOn: '2026-12-06' })).toBe(false);
    expect(staysEnded(drop, { ...values, opensOn: '2026-12-02' })).toBe(false);
    expect(staysEnded({ ...drop, ended: false }, values)).toBe(false);
    expect(staysEnded(undefined, values)).toBe(false);
  });
});
