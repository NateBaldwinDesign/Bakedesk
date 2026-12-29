import { describe, expect, it } from 'vitest';
import { AD_RULES, adSlotHtml, adSlotPositions, placeAds, previewAdSpaces, type PostBlock } from './adSlots';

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

describe('placeAds (BLOG-23)', () => {
  const ADS = { on: true, publisherId: 'ca-pub-1234567890123456', slotId: '9876543210' };
  // jsdom writes `hidden=""`; both forms are markers.
  const body = `<p>One.</p>${adSlotHtml(1)}<p>Two.</p><aside data-ad-slot="2" hidden="" aria-hidden="true"></aside>`;

  it('removes every reserved space when ads are off, blank or turned off for the post', () => {
    for (const ads of [null, { ...ADS, on: false }, { ...ADS, slotId: '' }, { ...ADS, publisherId: 'ca-pub-1' }]) {
      expect(placeAds(body, ads)).toEqual({ html: '<p>One.</p><p>Two.</p>', count: 0 });
    }
  });

  it('fills each space with a labelled in-article ad unit, pushed once', () => {
    const { html, count } = placeAds(body, ADS);
    expect(count).toBe(2);
    expect(html.match(/<ins class="adsbygoogle"/g)).toHaveLength(2);
    expect(html.match(/adsbygoogle \|\| \[\]\)\.push\(\{\}\)/g)).toHaveLength(2);
    expect(html.match(/>Advertisement</g)).toHaveLength(2);
    expect(html).toContain('data-ad-client="ca-pub-1234567890123456" data-ad-slot="9876543210"');
    expect(html).toContain('data-ad-layout="in-article" data-ad-format="fluid"');
    expect(html).toContain('<aside data-ad-space="1" aria-label="Advertisement">');
    expect(html).not.toContain('hidden');
  });
});

describe('previewAdSpaces (PREVIEW-01)', () => {
  const body = `<p>One.</p>${adSlotHtml(1)}<p>Two.</p><aside data-ad-slot="2" hidden="" aria-hidden="true"></aside>`;

  it('turns each reserved space into a labelled empty box, with no Google code', () => {
    const html = previewAdSpaces(body, true);
    expect(html.match(/<p data-ad-label="">Ad space<\/p>/g)).toHaveLength(2);
    expect(html).not.toMatch(/adsbygoogle|<script/);
    expect(html).not.toMatch(/data-ad-slot/);
  });

  it('removes the spaces on a post with No ads', () => {
    expect(previewAdSpaces(body, false)).toBe('<p>One.</p><p>Two.</p>');
  });
});
