import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { settingsDataSchema } from '../../src/logic/contracts';
import { MAX_PHOTO_BYTES } from '../../src/logic/goodsContracts';
import { MAX_LOGO_BYTES } from '../../src/logic/setupContracts';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const errorText = (reply: ApiResponse) => (reply.ok ? '' : `${reply.error.code}: ${reply.error.message}`);

async function shop() {
  const signedIn = await signedInShop();
  const setting = (key: string) => signedIn.env.tabs.readRows('Settings').find((row) => row.key === key)?.value ?? '';
  return { ...signedIn, setting };
}

describe('settings.uploadLogo and settings.removeLogo (SF-01)', () => {
  it('saves a link-shared PNG logo in the shop folder, records it and clears the storefront cache', async () => {
    const { env, call, setting } = await shop();
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);

    const reply = call('settings.uploadLogo', { image: PNG });
    expect(errorText(reply)).toBe('');
    const data = settingsDataSchema.parse((reply as { data: unknown }).data);

    const fileId = setting('logo_file_id');
    expect(env.files.get(fileId)).toMatchObject({ name: 'logo.png', parentId: setting('drive_storefront_id'), linkShared: true });
    expect(data.settings.logo_file_id).toBe(fileId);
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'logo_file_id')?.public).toMatch(/TRUE/i);
  });

  it('names a JPEG logo .jpg and trashes the logo it replaces', async () => {
    const { env, call, setting } = await shop();
    call('settings.uploadLogo', { image: PNG });
    const first = setting('logo_file_id');

    expect(errorText(call('settings.uploadLogo', { image: JPEG }))).toBe('');
    expect(setting('logo_file_id')).not.toBe(first);
    expect(env.files.get(setting('logo_file_id'))?.name).toBe('logo.jpg');
    expect(env.files.get(first)?.trashed).toBe(true);
  });

  it('removes the logo and trashes its file', async () => {
    const { env, call, setting } = await shop();
    call('settings.uploadLogo', { image: PNG });
    const fileId = setting('logo_file_id');
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);

    expect(errorText(call('settings.removeLogo', {}))).toBe('');
    expect(setting('logo_file_id')).toBe('');
    expect(env.files.get(fileId)?.trashed).toBe(true);
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
  });

  it('keeps going when the old logo can’t be trashed, and notes it in the Log tab', async () => {
    const { env, call, setting } = await shop();
    call('settings.uploadLogo', { image: PNG });
    env.tabs.updateCells('Settings', env.tabs.readRows('Settings').findIndex((row) => row.key === 'logo_file_id'), {
      value: 'pasted_by_the_baker_000000',
    });

    expect(errorText(call('settings.removeLogo', {}))).toBe('');
    expect(setting('logo_file_id')).toBe('');
    expect(env.tabs.readRows('Log').map((row) => row.message).join(' ')).toMatch(/old logo/);
  });

  it('refuses other file types, logos that are too big, and anonymous callers', async () => {
    const { env, call } = await shop();
    expect(errorText(call('settings.uploadLogo', { image: 'R0lGODlhAQABAAAAACw=' }))).toMatch(/^BAD_REQUEST: .*JPEG, PNG or SVG/);
    const huge = `iVBORw0KGgo${'A'.repeat(Math.ceil(MAX_LOGO_BYTES / 3) * 4)}`;
    expect(errorText(call('settings.uploadLogo', { image: huge }))).toMatch(/^BAD_REQUEST: .*too big/);
    const { handleRequest } = await import('./Main');
    for (const action of ['settings.uploadLogo', 'settings.removeLogo']) {
      const anonymous = handleRequest(JSON.stringify({ action, payload: { image: PNG } }), env);
      expect(errorText(anonymous)).toMatch(/^UNAUTHORIZED/);
    }
    expect([...env.files.values()].some((item) => !item.folder)).toBe(false);
  });
});

describe.each([
  ['HeaderLogo', 'header_logo_file_id', 'header-logo.png', 'header_logo_mask'],
  ['HeaderLogo2', 'header_logo_2_file_id', 'header-logo-2.png', 'header_logo_2_mask'],
] as const)('settings.upload%s and its remove (SF-HEADER-01, SF-HEADER-02)', (name, key, file, maskKey) => {
  it('keeps an SVG logo’s outline with it, and clears the outline when a PNG replaces it or the logo is removed (SF-HEADER-03)', async () => {
    const { call, setting } = await shop();
    expect(errorText(call(`settings.upload${name}`, { image: PNG, mask: PNG }))).toBe('');
    expect(setting(maskKey)).toBe(PNG);
    expect(errorText(call(`settings.upload${name}`, { image: PNG }))).toBe('');
    expect(setting(maskKey)).toBe('');
    call(`settings.upload${name}`, { image: PNG, mask: PNG });
    expect(errorText(call(`settings.remove${name}`, {}))).toBe('');
    expect(setting(maskKey)).toBe('');
    expect(errorText(call(`settings.upload${name}`, { image: PNG, mask: '=IMPORTXML("x")' }))).toMatch(/^BAD_REQUEST/);
    expect(errorText(call('settings.save', { values: { [maskKey]: PNG } }))).not.toBe('');
  });

  it('saves a public header logo beside the main logo, and removes it without touching the main one', async () => {
    const { env, call, setting } = await shop();
    call('settings.uploadLogo', { image: PNG });
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);

    expect(errorText(call(`settings.upload${name}`, { image: PNG }))).toBe('');
    const fileId = setting(key);
    expect(env.files.get(fileId)).toMatchObject({ name: file, parentId: setting('drive_storefront_id'), linkShared: true });
    expect(env.tabs.readRows('Settings').find((row) => row.key === key)?.public).toMatch(/TRUE/i);
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();

    expect(errorText(call(`settings.remove${name}`, {}))).toBe('');
    expect(setting(key)).toBe('');
    expect(env.files.get(fileId)?.trashed).toBe(true);
    expect(setting('logo_file_id')).not.toBe('');
  });

  it('refuses other file types and anonymous callers', async () => {
    const { env, call } = await shop();
    expect(errorText(call(`settings.upload${name}`, { image: 'R0lGODlhAQABAAAAACw=' }))).toMatch(/^BAD_REQUEST: .*JPEG, PNG or SVG/);
    const { handleRequest } = await import('./Main');
    for (const action of [`settings.upload${name}`, `settings.remove${name}`]) {
      const anonymous = handleRequest(JSON.stringify({ action, payload: { image: PNG } }), env);
      expect(errorText(anonymous)).toMatch(/^UNAUTHORIZED/);
    }
    expect([...env.files.values()].some((item) => !item.folder)).toBe(false);
  });
});

describe('settings.uploadHero and settings.removeHero (SF-02)', () => {
  it('saves a link-shared JPEG hero image in the shop folder as the public cover and clears the storefront cache', async () => {
    const { env, call, setting } = await shop();
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);

    const reply = call('settings.uploadHero', { image: JPEG });
    expect(errorText(reply)).toBe('');
    const data = settingsDataSchema.parse((reply as { data: unknown }).data);

    const fileId = setting('cover_file_id');
    expect(env.files.get(fileId)).toMatchObject({ name: 'hero.jpg', parentId: setting('drive_storefront_id'), linkShared: true });
    expect(data.settings.cover_file_id).toBe(fileId);
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'cover_file_id')?.public).toMatch(/TRUE/i);
  });

  it('trashes the hero image it replaces, and removes it without touching the logo', async () => {
    const { env, call, setting } = await shop();
    call('settings.uploadLogo', { image: PNG });
    call('settings.uploadHero', { image: JPEG });
    const first = setting('cover_file_id');
    call('settings.uploadHero', { image: JPEG });
    const second = setting('cover_file_id');
    expect(second).not.toBe(first);
    expect(env.files.get(first)?.trashed).toBe(true);

    expect(errorText(call('settings.removeHero', {}))).toBe('');
    expect(setting('cover_file_id')).toBe('');
    expect(env.files.get(second)?.trashed).toBe(true);
    expect(setting('logo_file_id')).not.toBe('');
  });

  it('keeps going when the old hero image can’t be trashed, and notes it in the Log tab', async () => {
    const { env, call, setting } = await shop();
    call('settings.uploadHero', { image: JPEG });
    env.tabs.updateCells('Settings', env.tabs.readRows('Settings').findIndex((row) => row.key === 'cover_file_id'), {
      value: 'pasted_by_the_baker_000000',
    });

    expect(errorText(call('settings.removeHero', {}))).toBe('');
    expect(setting('cover_file_id')).toBe('');
    expect(env.tabs.readRows('Log').map((row) => row.message).join(' ')).toMatch(/old hero image/);
  });

  it('refuses PNGs, photos that are too big, and anonymous callers', async () => {
    const { env, call } = await shop();
    expect(errorText(call('settings.uploadHero', { image: PNG }))).toMatch(/^BAD_REQUEST: .*JPEG/);
    const huge = `/9j/${'A'.repeat(Math.ceil(MAX_PHOTO_BYTES / 3) * 4)}`;
    expect(errorText(call('settings.uploadHero', { image: huge }))).toMatch(/^BAD_REQUEST: .*too big/);
    const { handleRequest } = await import('./Main');
    for (const action of ['settings.uploadHero', 'settings.removeHero']) {
      const anonymous = handleRequest(JSON.stringify({ action, payload: { image: JPEG } }), env);
      expect(errorText(anonymous)).toMatch(/^UNAUTHORIZED/);
    }
    expect([...env.files.values()].some((item) => !item.folder)).toBe(false);
  });
});

describe('settings.uploadAboutPhoto and settings.removeAboutPhoto (SF-R06)', () => {
  it('saves the About photo as a public link-shared JPEG, replaces and removes it, and clears the storefront cache', async () => {
    const { env, call, setting } = await shop();
    call('settings.uploadHero', { image: JPEG });
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);

    expect(errorText(call('settings.uploadAboutPhoto', { image: JPEG }))).toBe('');
    const first = setting('about_image_file_id');
    expect(env.files.get(first)).toMatchObject({ name: 'about.jpg', parentId: setting('drive_storefront_id'), linkShared: true });
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'about_image_file_id')?.public).toMatch(/TRUE/i);

    call('settings.uploadAboutPhoto', { image: JPEG });
    expect(env.files.get(first)?.trashed).toBe(true);
    const second = setting('about_image_file_id');
    expect(errorText(call('settings.removeAboutPhoto', {}))).toBe('');
    expect(setting('about_image_file_id')).toBe('');
    expect(env.files.get(second)?.trashed).toBe(true);
    expect(setting('cover_file_id')).not.toBe('');
  });

  it('saves, replaces and removes the landing page photo without touching the hero image (LANDING-01)', async () => {
    const { env, call, setting } = await shop();
    call('settings.uploadHero', { image: JPEG });
    const hero = setting('cover_file_id');
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);
    expect(errorText(call('settings.uploadLandingPhoto', { image: JPEG }))).toBe('');
    const first = setting('landing_photo_file_id');
    expect(env.files.get(first)).toMatchObject({ name: 'landing.jpg', parentId: setting('drive_storefront_id'), linkShared: true });
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();

    call('settings.uploadLandingPhoto', { image: JPEG });
    expect(env.files.get(first)?.trashed).toBe(true);
    expect(errorText(call('settings.removeLandingPhoto', {}))).toBe('');
    expect(setting('landing_photo_file_id')).toBe('');
    expect(setting('cover_file_id')).toBe(hero);
    expect(errorText(call('settings.uploadLandingPhoto', { image: PNG }))).toMatch(/^BAD_REQUEST: .*JPEG/);
    const { handleRequest } = await import('./Main');
    for (const action of ['settings.uploadLandingPhoto', 'settings.removeLandingPhoto']) {
      expect(errorText(handleRequest(JSON.stringify({ action, payload: { image: JPEG } }), env))).toMatch(/^UNAUTHORIZED/);
    }
  });

  it('saves, replaces and removes the farmstand photo the same way (FS-01)', async () => {
    const { env, call, setting } = await shop();
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);
    expect(errorText(call('settings.uploadFarmstandPhoto', { image: JPEG }))).toBe('');
    const first = setting('farmstand_photo_file_id');
    expect(env.files.get(first)).toMatchObject({ name: 'farmstand.jpg', parentId: setting('drive_storefront_id'), linkShared: true });
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    call('settings.uploadFarmstandPhoto', { image: JPEG });
    expect(env.files.get(first)?.trashed).toBe(true);
    expect(errorText(call('settings.removeFarmstandPhoto', {}))).toBe('');
    expect(setting('farmstand_photo_file_id')).toBe('');
    expect(errorText(call('settings.uploadFarmstandPhoto', { image: PNG }))).toMatch(/^BAD_REQUEST: .*JPEG/);
  });

  it('refuses PNGs and anonymous callers', async () => {
    const { env, call } = await shop();
    expect(errorText(call('settings.uploadAboutPhoto', { image: PNG }))).toMatch(/^BAD_REQUEST: .*JPEG/);
    const { handleRequest } = await import('./Main');
    for (const action of ['settings.uploadAboutPhoto', 'settings.removeAboutPhoto']) {
      const anonymous = handleRequest(JSON.stringify({ action, payload: { image: JPEG } }), env);
      expect(errorText(anonymous)).toMatch(/^UNAUTHORIZED/);
    }
  });
});
