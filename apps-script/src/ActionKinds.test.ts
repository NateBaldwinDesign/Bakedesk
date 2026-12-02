import { describe, expect, it } from 'vitest';
import { actionKind, ADMIN_ACTION_KINDS, changesData } from '../../src/logic/actionKinds';
import { ADMIN_ACTION_NAMES, PUBLIC_ACTION_NAMES } from './Main';

describe('admin action kinds (D-114)', () => {
  it('classifies every admin action the shop script answers, and nothing else', () => {
    expect(Object.keys(ADMIN_ACTION_KINDS).sort()).toEqual([...ADMIN_ACTION_NAMES].sort());
  });

  it('treats public and unknown actions as reads', () => {
    for (const action of PUBLIC_ACTION_NAMES) expect(actionKind(action)).toBe('read');
    expect(actionKind('toString')).toBe('read');
    expect(actionKind('nope.nope')).toBe('read');
  });

  it('marks only saves as changing data', () => {
    expect(changesData(actionKind('goods.save'))).toBe(true);
    expect(changesData(actionKind('orders.setStatus'))).toBe(true);
    expect(changesData(actionKind('goods.list'))).toBe(false);
    expect(changesData(actionKind('auth.logout'))).toBe(false);
  });
});
