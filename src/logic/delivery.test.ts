import { describe, expect, it } from 'vitest';
import { addressLine, addressProblem, DEFAULT_DELIVERY_NOTES, deliveryFull, deliveryNotesFor, deliveryOffer, HAND_OVER_NOTE, lookupText, readDeliveryNotes } from './delivery';

const shop = { on: true, hasArea: true, fee: 500, limit: 4 };

describe('deliveryOffer (DELIVERY-01)', () => {
  it.each([
    ['the shop setting on', shop, null, true],
    ['the shop setting off', { ...shop, on: false }, null, false],
    ['no area drawn', { ...shop, hasArea: false }, { delivery: 'offer' as const }, false],
    ['a drop that turns it on', { ...shop, on: false }, { delivery: 'offer' as const }, true],
    ['a drop that turns it off', shop, { delivery: 'none' as const }, false],
    ['a drop that follows the shop', shop, { delivery: 'shop' as const }, true],
  ])('follows %s', (_name, settings, drop, offered) => {
    expect(deliveryOffer(settings, drop).offered).toBe(offered);
  });

  it('uses the shop’s fee and limit when a drop’s are blank, but keeps a free delivery', () => {
    expect(deliveryOffer(shop, { deliveryFee: null, deliveryLimit: null })).toMatchObject({ fee: 500, limit: 4 });
    expect(deliveryOffer(shop, { deliveryFee: 0, deliveryLimit: 1 })).toMatchObject({ fee: 0, limit: 1 });
  });

  it('is full at the limit, and never without one', () => {
    expect([deliveryFull(2, 1), deliveryFull(2, 2), deliveryFull(null, 99)]).toEqual([false, true, false]);
  });
});

describe('delivery notes', () => {
  it('swaps the not-home note for a hand-over order', () => {
    const notes = deliveryNotesFor(DEFAULT_DELIVERY_NOTES, true);
    expect(notes[0]).toBe(HAND_OVER_NOTE);
    expect(notes.join(' ')).not.toContain('at your door');
    expect(deliveryNotesFor(DEFAULT_DELIVERY_NOTES, false).join(' ')).toContain('at your door');
  });

  it('uses the starting notes for an unreadable cell, but keeps an empty list', () => {
    expect(readDeliveryNotes('oops')).toEqual(DEFAULT_DELIVERY_NOTES);
    expect(readDeliveryNotes('[]')).toEqual([]);
  });
});

describe('delivery addresses', () => {
  const good = { street: '201 N Montezuma St', city: 'Prescott', state: 'az', zip: '86301' };
  it('writes one line and spots what’s missing', () => {
    expect(addressLine(good)).toBe('201 N Montezuma St, Prescott, AZ 86301');
    expect(addressProblem(good)).toEqual({});
    expect(Object.keys(addressProblem({ street: 'Montezuma', city: ' ', state: 'Arizona', zip: '863' }))).toEqual(['street', 'city', 'state', 'zip']);
  });

  it.each([
    ['12 Oak St Apt 4B, Prescott, AZ 86301', '12 Oak St, Prescott, AZ 86301'],
    ['12 Oak St, Unit 7, Prescott, AZ 86301', '12 Oak St, Prescott, AZ 86301'],
    ['12 Oak St #3, Prescott, AZ', '12 Oak St, Prescott, AZ'],
    ['12 Oak St\nPrescott, AZ', '12 Oak St, Prescott, AZ'],
    ['5 Unity Way, Prescott, AZ', '5 Unity Way, Prescott, AZ'],
  ])('looks up %s without the unit', (address, text) => expect(lookupText(address)).toBe(text));
});
