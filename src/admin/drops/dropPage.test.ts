import { describe, expect, it } from 'vitest';
import type { DropsListData } from '../../logic/dropContracts';
import { defaultDropTab, dropChoices, dropGroup, dropTabPath, landingPath, readDropTab } from './dropPage';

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

  it('opens an upcoming drop with no orders on Details, and every other drop on Orders', () => {
    expect(defaultDropTab(drop(), '2026-11-20')).toBe('details');
    expect(defaultDropTab(drop({ ordered: { g1: 2 } }), '2026-11-20')).toBe('orders');
    expect(defaultDropTab(drop(), '2026-11-30')).toBe('orders');
    expect(defaultDropTab(drop(), '2026-12-20')).toBe('orders');
  });

  it('reads the tab from the address and ignores unknown ones', () => {
    expect(readDropTab(new URLSearchParams('tab=bake'), drop(), '2026-11-30')).toBe('bake');
    expect(readDropTab(new URLSearchParams('tab=nonsense'), drop(), '2026-11-30')).toBe('orders');
    expect(dropTabPath('d 1', 'bake')).toBe('/admin/drop?id=d%201&tab=bake');
  });

  it('keeps a closed drop in Current until its pickup day has passed', () => {
    expect(dropGroup(drop(), '2026-11-30')).toBe('current');
    expect(dropGroup(drop(), '2026-12-06')).toBe('current');
    expect(dropGroup(drop(), '2026-12-08')).toBe('past');
    expect(dropGroup(drop(), '2026-11-20')).toBe('upcoming');
  });

  it('lands on the open drop, else the soonest pickup to come, else the Drops list, skipping test drops', () => {
    const open = drop({ dropId: 'open' });
    const next = drop({ dropId: 'next', opensOn: '2026-12-10', closesOn: '2026-12-12', pickupDate: '2026-12-13' });
    const test = drop({ dropId: 'test', test: true });
    expect(landingPath({ today: '2026-11-30', drops: [next, open, test] })).toBe('/admin/drop?id=open');
    expect(landingPath({ today: '2026-12-06', drops: [next, open] })).toBe('/admin/drop?id=open');
    expect(landingPath({ today: '2026-12-08', drops: [next, open] })).toBe('/admin/drop?id=next');
    expect(landingPath({ today: '2026-12-20', drops: [next, open] })).toBe('/admin/drops');
    expect(landingPath({ today: '2026-11-30', drops: [test] })).toBe('/admin/drops');
    expect(landingPath(undefined)).toBe('/admin/drops');
  });
});
