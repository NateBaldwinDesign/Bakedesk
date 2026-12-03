import { describe, expect, it } from 'vitest';
import type { OrderSummary } from '../../logic/orderContracts';
import { ordersDueOn, scheduleGroups, type ScheduleDrop } from './scheduleGroups';

const order = (orderId: string, changes: Partial<OrderSummary> = {}): OrderSummary => ({
  orderId,
  orderNumber: `B-${orderId}`,
  status: 'Confirmed',
  customerName: `Customer ${orderId}`,
  dueDate: '2026-12-18',
  dueTime: null,
  itemSummary: '1 × Loaf',
  total: 1000,
  balanceDue: 0,
  customerMarkedPaid: false,
  canceledByCustomer: false,
  needsReminder: [],
  delivery: false,
  ...changes,
});

const drop = (dropId: string, changes: Partial<ScheduleDrop> = {}): ScheduleDrop => ({
  dropId,
  name: `Drop ${dropId}`,
  pickupDate: '2026-12-20',
  ended: false,
  ...changes,
});

const TODAY = '2026-12-10';
const ids = (groups: ReturnType<typeof scheduleGroups>) =>
  groups.map((group) => [group.key, group.orders.map((o) => o.orderId), group.drops.map((d) => d.dropId)]);

describe('scheduleGroups', () => {
  it('puts overdue orders first, then each day nearest first, then orders with no due date', () => {
    const groups = scheduleGroups(
      [
        order('late2', { dueDate: '2026-12-08' }),
        order('later', { dueDate: '2026-12-22' }),
        order('none', { dueDate: null }),
        order('late1', { dueDate: '2026-12-01' }),
        order('soon', { dueDate: '2026-12-11' }),
        order('today', { dueDate: TODAY }),
      ],
      [],
      TODAY,
    );
    expect(ids(groups)).toEqual([
      ['overdue', ['late1', 'late2'], []],
      ['2026-12-10', ['today'], []],
      ['2026-12-11', ['soon'], []],
      ['2026-12-22', ['later'], []],
      ['undated', ['none'], []],
    ]);
    expect(groups.map((group) => group.kind)).toEqual(['overdue', 'day', 'day', 'day', 'undated']);
  });

  it('sorts a day by pickup time, untimed orders last, and lists an order only once', () => {
    const requests = [order('r', { status: 'Request', dueTime: '09:00' })];
    const open = [order('b', { dueTime: '14:00' }), order('c'), order('a', { dueTime: '10:30' }), order('r', { status: 'Request', dueTime: '09:00' })];
    expect(ids(scheduleGroups([...requests, ...open], [], TODAY))).toEqual([['2026-12-18', ['r', 'a', 'b', 'c'], []]]);
  });

  it('keeps requests but leaves out finished and canceled orders', () => {
    const groups = scheduleGroups(
      [order('req', { status: 'Request' }), order('done', { status: 'Complete' }), order('gone', { status: 'Canceled' })],
      [],
      TODAY,
    );
    expect(ids(groups)).toEqual([['2026-12-18', ['req'], []]]);
  });

  it('gives an upcoming drop pickup day its own heading, even with no orders yet', () => {
    const groups = scheduleGroups(
      [order('x', { dueDate: '2026-12-20' })],
      [drop('d1'), drop('d2', { pickupDate: '2026-12-30' }), drop('old', { pickupDate: '2026-12-01' }), drop('stopped', { ended: true })],
      TODAY,
    );
    expect(ids(groups)).toEqual([
      ['2026-12-20', ['x'], ['d1']],
      ['2026-12-30', [], ['d2']],
    ]);
  });

  it('is empty when nothing is coming up', () => {
    expect(scheduleGroups([], [drop('old', { pickupDate: '2026-12-01' })], TODAY)).toEqual([]);
  });
});

describe('ordersDueOn', () => {
  it('lists one day’s unfinished orders in pickup-time order', () => {
    const orders = [
      order('b', { dueTime: '14:00' }),
      order('other', { dueDate: '2026-12-19' }),
      order('a', { dueTime: '08:00' }),
      order('done', { status: 'Complete' }),
    ];
    expect(ordersDueOn(orders, '2026-12-18').map((o) => o.orderId)).toEqual(['a', 'b']);
  });
});
