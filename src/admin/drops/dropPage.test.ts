import { describe, expect, it } from 'vitest';
import type { DropsListData } from '../../logic/dropContracts';
import { dropChoices, dropFilterOf, dropGroup, openDropId, readDropChoice } from './dropPage';

type ListedDrop = DropsListData['drops'][number];

const drop = (changes: Partial<ListedDrop> = {}): ListedDrop => ({
  dropId: 'd1',
  name: 'Holiday pies',
  message: '',
  pickupDate: '2026-12-07',
  opensOn: '2026-11-28',
  closesOn: '2026-12-05',
  goods: [],
  ended: false,
  photoUrl: '',
  colors: null,
  ordered: {},
  ...changes,
});

describe('drop page (NAV-DROPS-01)', () => {
  it('offers current and upcoming drops for a new order, soonest first, keeping the one the baker came from', () => {
    const data = {
      today: '2026-12-10',
      drops: [
        drop({ dropId: 'late', name: 'Spring', pickupDate: '2027-03-01' }),
        drop({ dropId: 'past', name: 'Fall', pickupDate: '2026-10-01' }),
        drop({ dropId: 'soon', name: 'Winter', pickupDate: '2026-12-20' }),
      ],
    };
    expect(dropChoices(data).map((choice) => choice.dropId)).toEqual(['soon', 'late']);
    expect(dropChoices(data, 'past').map((choice) => choice.dropId)).toEqual(['past', 'soon', 'late']);
  });

  it('keeps a closed drop in Current until its pickup day has passed', () => {
    expect(dropGroup(drop(), '2026-11-30')).toBe('current');
    expect(dropGroup(drop(), '2026-12-06')).toBe('current');
    expect(dropGroup(drop(), '2026-12-08')).toBe('past');
    expect(dropGroup(drop(), '2026-11-20')).toBe('upcoming');
  });

  it('finds the drop that is open right now, skipping test drops (ADMIN-ORDERS-02)', () => {
    const open = drop({ dropId: 'open' });
    const next = drop({ dropId: 'next', opensOn: '2026-12-10', closesOn: '2026-12-12', pickupDate: '2026-12-13' });
    const test = drop({ dropId: 'test', test: true });
    expect(openDropId({ today: '2026-11-30', drops: [next, test, open] })).toBe('open');
    expect(openDropId({ today: '2026-12-06', drops: [next, open] })).toBeUndefined();
    expect(openDropId({ today: '2026-11-30', drops: [test] })).toBeUndefined();
    expect(openDropId(undefined)).toBeUndefined();
  });

  it('starts the Orders filter on the open drop, but keeps the baker’s own choice (ADMIN-ORDERS-02)', () => {
    const data = { today: '2026-11-30', drops: [drop({ dropId: 'open' })] };
    expect(readDropChoice(new URLSearchParams(''), data)).toBe('open');
    expect(readDropChoice(new URLSearchParams(''), { ...data, today: '2026-12-20' })).toBe('all');
    expect(readDropChoice(new URLSearchParams('drop=all'), data)).toBe('all');
    expect(readDropChoice(new URLSearchParams('drop=none'), data)).toBe('none');
    expect(readDropChoice(new URLSearchParams('drop=d9'), data)).toBe('d9');
    expect(dropFilterOf('all')).toBeUndefined();
    expect(dropFilterOf('none')).toBeNull();
    expect(dropFilterOf('d9')).toBe('d9');
  });
});
