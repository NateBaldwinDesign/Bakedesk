import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES } from './model';
import { mapsLink, pickupInstructionsFor, showsPickupPlace } from './pickupPlace';

describe('pickup place (DELIVERY-01)', () => {
  it('shows only for a pickup order that’s paid and not finished', () => {
    expect(ORDER_STATUSES.filter((status) => showsPickupPlace({ status, delivery: false }))).toEqual(['Paid']);
    expect(ORDER_STATUSES.filter((status) => showsPickupPlace({ status, delivery: true }))).toEqual([]);
  });

  it('uses the drop’s own instructions when on, even blank ones', () => {
    expect(pickupInstructionsFor(' Knock ', null)).toBe('Knock');
    expect(pickupInstructionsFor('Knock', { ownPickupInstructions: false, pickupInstructions: 'Cabinet' })).toBe('Knock');
    expect(pickupInstructionsFor('Knock', { ownPickupInstructions: true, pickupInstructions: 'Cabinet' })).toBe('Cabinet');
    expect(pickupInstructionsFor('Knock', { ownPickupInstructions: true, pickupInstructions: '' })).toBe('');
  });

  it('links to a map search, with nothing for a blank address', () => {
    expect(mapsLink('1 Main St\nPrescott & Co')).toBe('https://www.google.com/maps/search/?api=1&query=1%20Main%20St%20Prescott%20%26%20Co');
    expect(mapsLink(' ')).toBe('');
  });
});
