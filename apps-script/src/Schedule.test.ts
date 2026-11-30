import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { scheduleDataSchema } from '../../src/logic/scheduleContracts';
import { makeTestEnv, signedInShop } from './testEnv';

const data = (reply: ApiResponse) => {
  if (!reply.ok) throw new Error(reply.error.message);
  return scheduleDataSchema.parse(reply.data);
};
const errorCode = (reply: ApiResponse) => (reply.ok ? null : reply.error.code);

const order = (due_date: string, status: string) => ({ order_id: `ord_${due_date}_${status}`, due_date, status });

describe('schedule.get (P3-T04)', () => {
  it('counts orders per day for the month, leaving out canceled ones and other months', async () => {
    const { env, call } = await signedInShop();
    env.tabs.appendRows('Orders', [
      order('2026-12-05', 'Request'),
      order('2026-12-05', 'Paid'),
      order('2026-12-05', 'Canceled'),
      order('2026-12-24', 'Complete'),
      order('2027-01-02', 'Confirmed'),
      order('not a date', 'Paid'),
    ]);
    const reply = data(call('schedule.get', { month: '2026-12' }));
    expect(reply.orderCounts).toEqual({ '2026-12-05': 2, '2026-12-24': 1 });
  });

  it("returns the pause switch, limits, blocked dates and today's date in the shop's time zone", async () => {
    const { env, call } = await signedInShop();
    call('blocked.save', { date: '2026-12-25', reason: 'Christmas' });
    call('settings.save', { values: { paused: true, max_orders_per_day: '' } });
    env.clock.now = new Date('2026-12-02T04:30:00Z');
    const reply = data(call('schedule.get', { month: '2026-12' }));
    expect(reply).toMatchObject({
      today: '2026-12-01',
      paused: true,
      maxOrdersPerDay: null,
      leadTimeDays: 3,
      bookingHorizonMonths: 3,
      blockedDates: [{ date: '2026-12-25', reason: 'Christmas' }],
    });
  });

  it('refuses a bad month and callers without a session', async () => {
    const { call } = await signedInShop();
    expect(errorCode(call('schedule.get', { month: '2026-13' }))).toBe('BAD_REQUEST');
    expect(errorCode(call('schedule.get'))).toBe('BAD_REQUEST');
    const { handleRequest } = await import('./Main');
    expect(errorCode(handleRequest(JSON.stringify({ action: 'schedule.get', payload: { month: '2026-12' } }), makeTestEnv()))).toBe(
      'UNAUTHORIZED',
    );
  });
});
