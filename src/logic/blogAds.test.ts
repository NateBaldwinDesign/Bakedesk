import { describe, expect, it } from 'vitest';
import { adsActive, adsTxt, blogAdsSavePayload, isAdSlotId, isPublisherId, NO_BLOG_ADS, publisherIdFrom } from './blogAds';

const PUB = 'ca-pub-1234567890123456';

describe('AdSense IDs (BLOG-23)', () => {
  it('accepts only ca-pub- and 16 digits, and only digits for the ad unit', () => {
    expect(isPublisherId(PUB)).toBe(true);
    expect(isPublisherId('ca-pub-123456789012345')).toBe(false);
    expect(isPublisherId('ca-pub-12345678901234567')).toBe(false);
    expect(isPublisherId('pub-1234567890123456')).toBe(false);
    expect(isPublisherId('ca-pub-1234567890123456"><script>')).toBe(false);
    expect(isAdSlotId('1234567890')).toBe(true);
    expect(isAdSlotId('12a4')).toBe(false);
    expect(isAdSlotId('')).toBe(false);
    expect(isAdSlotId('1'.repeat(21))).toBe(false);
  });

  it('tidies a pasted publisher ID: spaces, capitals and a missing ca-', () => {
    expect(publisherIdFrom('  CA-PUB-1234567890123456 ')).toBe(PUB);
    expect(publisherIdFrom('pub-1234567890123456')).toBe(PUB);
    expect(publisherIdFrom('')).toBe('');
  });
});

describe('ads.txt (BLOG-23)', () => {
  it('is Google’s one line for a saved publisher ID, and nothing without one', () => {
    expect(adsTxt(PUB)).toBe('google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n');
    expect(adsTxt('')).toBeNull();
    expect(adsTxt('ca-pub-12')).toBeNull();
  });
});

describe('adsActive (BLOG-23)', () => {
  it('is on only when switched on with both IDs', () => {
    expect(adsActive(NO_BLOG_ADS)).toBe(false);
    expect(adsActive({ on: true, publisherId: PUB, slotId: '123' })).toBe(true);
    expect(adsActive({ on: false, publisherId: PUB, slotId: '123' })).toBe(false);
    expect(adsActive({ on: true, publisherId: '', slotId: '123' })).toBe(false);
    expect(adsActive({ on: true, publisherId: PUB, slotId: '' })).toBe(false);
    expect(adsActive({ on: true, publisherId: 'ca-pub-1', slotId: '123' })).toBe(false);
  });
});

describe('blogAdsSavePayload (BLOG-23)', () => {
  const parse = (value: unknown) => blogAdsSavePayload.safeParse(value);

  it('saves blank IDs while ads are off, and tidies the publisher ID', () => {
    expect(parse({ on: false, publisherId: '', slotId: '' }).data).toEqual({ on: false, publisherId: '', slotId: '' });
    expect(parse({ on: false, publisherId: 'pub-1234567890123456', slotId: ' 42 ' }).data).toEqual({ on: false, publisherId: PUB, slotId: '42' });
  });

  it('refuses mistyped IDs, and turning ads on without both', () => {
    const issues = (value: unknown) => parse(value).error?.issues.map((issue) => [issue.path.join('.'), issue.message]);
    expect(issues({ on: false, publisherId: 'ca-pub-12', slotId: '' })).toEqual([['publisherId', expect.stringContaining('ca-pub-')]]);
    expect(issues({ on: false, publisherId: '', slotId: '12-3' })).toEqual([['slotId', expect.stringContaining('numbers')]]);
    expect(issues({ on: true, publisherId: '', slotId: '' })).toEqual([
      ['publisherId', expect.stringContaining('Add')],
      ['slotId', expect.stringContaining('Add')],
    ]);
  });
});
