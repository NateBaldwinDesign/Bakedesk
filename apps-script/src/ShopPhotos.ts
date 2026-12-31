/**
 * The shop's own pictures in the baker's Drive: the logo (`settings.uploadLogo`, `settings.removeLogo`, SF-01) and the
 * storefront hero image (`settings.uploadHero`, `settings.removeHero`, SF-02), saved as `cover_file_id`, and the
 * Our story photo (`settings.uploadAboutPhoto`, `settings.removeAboutPhoto`, SF-R06), saved as `about_image_file_id`, and
 * the storefront header's own two logos (`settings.uploadHeaderLogo`, `settings.removeHeaderLogo`, SF-HEADER-01, and
 * `settings.uploadHeaderLogo2`, `settings.removeHeaderLogo2`, SF-HEADER-02), for example a light and a dark version,
 * the farmstand's small photo (`settings.uploadFarmstandPhoto`, `settings.removeFarmstandPhoto`, FS-01), and the
 * landing page's wide photo (`settings.uploadLandingPhoto`, `settings.removeLandingPhoto`, LANDING-01).
 */
import type { SettingsData } from '../../src/logic/contracts';
import { settingsUploadAboutPhotoPayload, settingsUploadHeroPayload, settingsUploadLogoPayload } from '../../src/logic/setupContracts';
import { PNG_BASE64 } from '../../src/logic/drive';
import type { ShopEnv } from './Env';
import { readSetting, shopFolder } from './DriveFolders';
import { clearStorefrontCache, getSettings } from './Settings';
import { appendRow, logLine, parsePayload, updateRow } from './Table';

interface ShopPhoto {
  key:
    | 'logo_file_id'
    | 'header_logo_file_id'
    | 'header_logo_2_file_id'
    | 'cover_file_id'
    | 'about_image_file_id'
    | 'farmstand_photo_file_id'
    | 'landing_photo_file_id';
  /** The file name without its extension, and the words for it in the Log tab. */
  file: string;
  label: string;
  /** Logos only: where an SVG logo's outline is saved (SF-HEADER-03). */
  mask?: 'logo_mask' | 'header_logo_mask' | 'header_logo_2_mask';
}

const LOGO: ShopPhoto = { key: 'logo_file_id', file: 'logo', label: 'logo', mask: 'logo_mask' };
const HEADER_LOGO: ShopPhoto = { key: 'header_logo_file_id', file: 'header-logo', label: 'header logo', mask: 'header_logo_mask' };
const HEADER_LOGO_2: ShopPhoto = { key: 'header_logo_2_file_id', file: 'header-logo-2', label: 'second header logo', mask: 'header_logo_2_mask' };
const HERO: ShopPhoto = { key: 'cover_file_id', file: 'hero', label: 'hero image' };
const ABOUT: ShopPhoto = { key: 'about_image_file_id', file: 'about', label: 'Our story photo' };
const FARMSTAND: ShopPhoto = { key: 'farmstand_photo_file_id', file: 'farmstand', label: 'farmstand photo' };
const LANDING: ShopPhoto = { key: 'landing_photo_file_id', file: 'landing', label: 'landing page photo' };

/** All the pictures are public: the storefront (and the invoice, for the logo) show them. */
function setPublic(env: ShopEnv, key: string, value: string): void {
  if (!updateRow(env, 'Settings', 'key', key, { value })) appendRow(env, 'Settings', { key, value, public: 'TRUE' });
}

/** Saves the file ID, and for a logo its SVG outline ('' when it isn't an SVG) so an old outline never outlives its logo. */
function setPhoto(env: ShopEnv, photo: ShopPhoto, fileId: string, mask = ''): void {
  setPublic(env, photo.key, fileId);
  if (photo.mask) setPublic(env, photo.mask, mask);
}

function trashOld(env: ShopEnv, photo: ShopPhoto, action: string, fileId: string): void {
  if (!fileId) return;
  try {
    env.drive.trash(fileId);
  } catch {
    // BakeDesk can only trash files it made; a picture added by hand stays where it is.
    logLine(env, 'warn', action, `The old ${photo.label} (${fileId}) couldn't be moved to the trash. Remove it in Drive if you don't need it.`);
  }
}

/** Saves the picture in the shop's Drive folder, points Settings at it and trashes the one it replaced. */
function uploadPhoto(env: ShopEnv, photo: ShopPhoto, action: string, image: string, mask = ''): SettingsData {
  const png = PNG_BASE64.test(image);
  const folderId = env.withLock(() => shopFolder(env, 'storefront'));
  const fileId = env.drive.saveImage(folderId, `${photo.file}.${png ? 'png' : 'jpg'}`, image, png ? 'image/png' : 'image/jpeg');
  let oldFileId = '';
  try {
    env.withLock(() => {
      oldFileId = readSetting(env, photo.key);
      setPhoto(env, photo, fileId, mask);
    });
  } catch (error) {
    env.drive.trash(fileId);
    throw error;
  }
  if (oldFileId !== fileId) trashOld(env, photo, action, oldFileId);
  clearStorefrontCache(env);
  return getSettings(env);
}

function removePhoto(env: ShopEnv, photo: ShopPhoto, action: string): SettingsData {
  let oldFileId = '';
  env.withLock(() => {
    oldFileId = readSetting(env, photo.key);
    setPhoto(env, photo, '');
  });
  trashOld(env, photo, action, oldFileId);
  clearStorefrontCache(env);
  return getSettings(env);
}

export function uploadLogo(payload: unknown, env: ShopEnv): SettingsData {
  const { image, mask } = parsePayload(settingsUploadLogoPayload, payload);
  return uploadPhoto(env, LOGO, 'settings.uploadLogo', image, mask);
}

export const removeLogo = (_payload: unknown, env: ShopEnv): SettingsData => removePhoto(env, LOGO, 'settings.removeLogo');

export function uploadHeaderLogo(payload: unknown, env: ShopEnv): SettingsData {
  const { image, mask } = parsePayload(settingsUploadLogoPayload, payload);
  return uploadPhoto(env, HEADER_LOGO, 'settings.uploadHeaderLogo', image, mask);
}

export const removeHeaderLogo = (_payload: unknown, env: ShopEnv): SettingsData =>
  removePhoto(env, HEADER_LOGO, 'settings.removeHeaderLogo');

export function uploadHeaderLogo2(payload: unknown, env: ShopEnv): SettingsData {
  const { image, mask } = parsePayload(settingsUploadLogoPayload, payload);
  return uploadPhoto(env, HEADER_LOGO_2, 'settings.uploadHeaderLogo2', image, mask);
}

export const removeHeaderLogo2 = (_payload: unknown, env: ShopEnv): SettingsData =>
  removePhoto(env, HEADER_LOGO_2, 'settings.removeHeaderLogo2');

export function uploadHero(payload: unknown, env: ShopEnv): SettingsData {
  const { image } = parsePayload(settingsUploadHeroPayload, payload);
  return uploadPhoto(env, HERO, 'settings.uploadHero', image);
}

export const removeHero = (_payload: unknown, env: ShopEnv): SettingsData => removePhoto(env, HERO, 'settings.removeHero');

export function uploadAboutPhoto(payload: unknown, env: ShopEnv): SettingsData {
  const { image } = parsePayload(settingsUploadAboutPhotoPayload, payload);
  return uploadPhoto(env, ABOUT, 'settings.uploadAboutPhoto', image);
}

export const removeAboutPhoto = (_payload: unknown, env: ShopEnv): SettingsData => removePhoto(env, ABOUT, 'settings.removeAboutPhoto');

export function uploadFarmstandPhoto(payload: unknown, env: ShopEnv): SettingsData {
  const { image } = parsePayload(settingsUploadAboutPhotoPayload, payload);
  return uploadPhoto(env, FARMSTAND, 'settings.uploadFarmstandPhoto', image);
}

export const removeFarmstandPhoto = (_payload: unknown, env: ShopEnv): SettingsData =>
  removePhoto(env, FARMSTAND, 'settings.removeFarmstandPhoto');

export function uploadLandingPhoto(payload: unknown, env: ShopEnv): SettingsData {
  const { image } = parsePayload(settingsUploadHeroPayload, payload);
  return uploadPhoto(env, LANDING, 'settings.uploadLandingPhoto', image);
}

export const removeLandingPhoto = (_payload: unknown, env: ShopEnv): SettingsData =>
  removePhoto(env, LANDING, 'settings.removeLandingPhoto');
