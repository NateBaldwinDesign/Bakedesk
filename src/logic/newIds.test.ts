import { describe, expect, it } from 'vitest';
import { isMadeId, makeId } from './newIds';

describe('row IDs (D-215)', () => {
  it('makes a prefix and 10 lowercase letters or digits that it recognizes', () => {
    const id = makeId('good', [0, 25, 26, 35, 36, 255, 1, 2, 3, 4, 99]);
    expect(id).toBe('good_az09adbcde');
    expect(isMadeId('good', id)).toBe(true);
  });

  it('refuses other prefixes, lengths and characters', () => {
    for (const id of ['drop_az09ad1234', 'good_az09ad123', 'good_az09ad12345', 'good_AZ09ad1234', 'good_az09ad12/4', 'old']) {
      expect(isMadeId('good', id)).toBe(false);
    }
  });
});
