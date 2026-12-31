import { describe, expect, it } from 'vitest';
import { orderPickupTimes, pickupTimePhrase, pickupTimesProblem, pickupTimeText } from './pickupTimes';

const range = { pickupFrom: '14:00', pickupUntil: '16:00' };

describe('drop pickup times (DROP-PICKUP-01)', () => {
  it('words a range, one time, and no time', () => {
    expect(pickupTimeText(range)).toBe('2:00 PM to 4:00 PM');
    expect(pickupTimeText({ pickupFrom: '09:30', pickupUntil: '' })).toBe('9:30 AM');
    expect(pickupTimeText({})).toBe('');
    expect(pickupTimePhrase(range)).toBe(' between 2:00 PM and 4:00 PM');
    expect(pickupTimePhrase({ pickupFrom: '12:00' })).toBe(' at 12:00 PM');
    expect(pickupTimePhrase({})).toBe('');
  });

  it('needs a start for every end, and the end after the start', () => {
    expect(pickupTimesProblem({})).toBeNull();
    expect(pickupTimesProblem({ pickupFrom: '14:00' })).toBeNull();
    expect(pickupTimesProblem(range)).toBeNull();
    expect(pickupTimesProblem({ pickupUntil: '16:00' })).toMatch(/Pickup from/);
    expect(pickupTimesProblem({ pickupFrom: '16:00', pickupUntil: '16:00' })).toMatch(/later/);
  });

  it('uses the order’s own time first, and the drop’s only for pickups still on its day', () => {
    const drop = { pickupDate: '2026-12-19', ...range };
    const order = { dueDate: '2026-12-19', dueTime: null, delivery: false };
    expect(orderPickupTimes(order, drop)).toEqual(range);
    expect(orderPickupTimes({ ...order, dueTime: '10:00' }, drop)).toEqual({ pickupFrom: '10:00' });
    expect(orderPickupTimes({ ...order, dueDate: '2026-12-20' }, drop)).toEqual({});
    expect(orderPickupTimes({ ...order, delivery: true }, drop)).toEqual({});
    expect(orderPickupTimes(order, null)).toEqual({});
  });
});
