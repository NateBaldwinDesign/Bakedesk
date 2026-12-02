import { describe, expect, it } from 'vitest';
import { bannerShowing } from './banner';

describe('bannerShowing (BK-04)', () => {
  const banner = { on: true, text: '  Pies this week!  ', from: '', until: '' };

  it('shows the trimmed text when on, with no dates', () => {
    expect(bannerShowing(banner, '2026-12-01')).toBe('Pies this week!');
  });

  it('hides it when off or blank', () => {
    expect(bannerShowing({ ...banner, on: false }, '2026-12-01')).toBe('');
    expect(bannerShowing({ ...banner, text: '  ' }, '2026-12-01')).toBe('');
  });

  it('shows it from the start date through the end date, both included', () => {
    const dated = { ...banner, from: '2026-12-05', until: '2026-12-10' };
    expect(bannerShowing(dated, '2026-12-04')).toBe('');
    expect(bannerShowing(dated, '2026-12-05')).toBe('Pies this week!');
    expect(bannerShowing(dated, '2026-12-10')).toBe('Pies this week!');
    expect(bannerShowing(dated, '2026-12-11')).toBe('');
  });

  it('allows only one of the dates', () => {
    expect(bannerShowing({ ...banner, until: '2026-12-10' }, '2026-11-01')).toBe('Pies this week!');
    expect(bannerShowing({ ...banner, from: '2026-12-05' }, '2027-06-01')).toBe('Pies this week!');
  });
});
