import { describe, expect, it } from 'vitest';
import { AD_RULES, adSlotPositions, type PostBlock } from './adSlots';

const p = (text: number): PostBlock => ({ tag: 'p', text });

describe('adSlotPositions', () => {
  it('gives short posts fewer spaces: none, then only the end one', () => {
    expect(adSlotPositions([])).toEqual([]);
    expect(adSlotPositions([p(300), p(300)])).toEqual([]);
    expect(adSlotPositions([p(600), p(600)])).toEqual([1]);
  });

  it('puts one after the intro, one every ~3 screens and one at the end, never more than 4', () => {
    const long = Array.from({ length: 40 }, () => p(500));
    const positions = adSlotPositions(long);
    expect(positions).toHaveLength(AD_RULES.max);
    expect(positions[0]).toBe(0);
    expect(positions[1]! - positions[0]!).toBe(6);
    expect(positions.at(-1)).toBe(39);
  });

  it('never splits a heading from its text or sits right before a list', () => {
    const blocks = [p(100), { tag: 'h2', text: 400 }, p(300), { tag: 'ul', text: 400 }, p(500), ...Array.from({ length: 4 }, () => p(500))];
    expect(adSlotPositions(blocks)[0]).toBe(3);
  });

  it('leaves the middle empty when the end space would crowd it', () => {
    expect(adSlotPositions([p(1500), p(800)])).toEqual([1]);
  });
});
