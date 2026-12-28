import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isLandingHost, landingPreview, landingRedirect } from './landing';
import { SITE, siteConfigSchema } from './siteConfig';
import type { PublicGood } from './logic/storefrontContracts';

const site = { shopOrigin: 'https://shop.example.com', landingHosts: ['example.com', 'www.example.com'], redirectToOpenDrop: true, landingMenuPreview: 6 };
const at = (hostname: string, pathname = '/', search = '', hash = '') => ({ hostname, pathname, search, hash });

describe('site.config.json (SITE-04)', () => {
  it('is valid, and a misspelled or missing setting fails', () => {
    expect(siteConfigSchema.parse(JSON.parse(readFileSync('site.config.json', 'utf8')))).toEqual(SITE);
    expect(() => siteConfigSchema.parse({ ...site, redirectToOpenDorp: true })).toThrow();
    expect(() => siteConfigSchema.parse({ ...site, redirectToOpenDrop: undefined })).toThrow();
    expect(() => siteConfigSchema.parse({ ...site, shopOrigin: 'https://shop.example.com/' })).toThrow();
  });
});

describe('landing addresses (SITE-04)', () => {
  it('knows the landing host, whatever its case', () => {
    expect(isLandingHost('Example.com', site)).toBe(true);
    expect(isLandingHost('shop.example.com', site)).toBe(false);
  });

  it('keeps the landing page, and moves every other address to the same place on the shop', () => {
    expect(landingRedirect(at('example.com'), site)).toBeNull();
    expect(landingRedirect(at('example.com', '/', '?utm_source=ig'), site)).toBeNull();
    expect(landingRedirect(at('www.example.com', '/drops/holiday', '?v=2'), site)).toBe('https://shop.example.com/drops/holiday?v=2');
    // The blog admin lives at /admin on the landing address (BLOG-05).
    expect(landingRedirect(at('example.com', '/admin'), site)).toBeNull();
    expect(landingRedirect(at('example.com', '/admin/post', '?id=p1'), site)).toBeNull();
    expect(landingRedirect(at('example.com', '/administer'), site)).toBe('https://shop.example.com/administer');
    // A blog post that isn't built yet says so on the blog, not the shop (BLOG-07).
    expect(landingRedirect(at('example.com', '/blog/new-pie/'), site)).toBeNull();
    expect(landingRedirect(at('example.com', '/blogroll'), site)).toBe('https://shop.example.com/blogroll');
    expect(landingRedirect(at('example.com', '/', '', '#/i/abc'), site)).toBe('https://shop.example.com/#/i/abc');
    expect(landingRedirect(at('shop.example.com', '/drops/holiday'), site)).toBeNull();
  });
});

describe('landingPreview (SITE-04)', () => {
  const good = (goodId: string, featured = false) => ({ goodId, featured }) as PublicGood;
  it('puts featured goods first and stops at the count', () => {
    const goods = [good('a'), good('b', true), good('c'), good('d', true)];
    expect(landingPreview(goods, 3).map((one) => one.goodId)).toEqual(['b', 'd', 'a']);
    expect(landingPreview(goods, 10)).toHaveLength(4);
  });
});
