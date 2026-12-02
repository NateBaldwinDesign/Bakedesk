/** The shop's own pictures in the baker's Drive: `settings.uploadLogo` and `settings.removeLogo` (SF-01). */
import type { SettingsData } from '../../src/logic/contracts';
import { settingsUploadLogoPayload } from '../../src/logic/setupContracts';
import { PNG_BASE64 } from '../../src/logic/drive';
import type { ShopEnv } from './Env';
import { readSetting, shopFolder } from './DriveFolders';
import { clearStorefrontCache, getSettings } from './Settings';
import { appendRow, logLine, parsePayload, updateRow } from './Table';

/** The logo is public: the storefront and invoice show it. */
function setLogo(env: ShopEnv, fileId: string): void {
  if (!updateRow(env, 'Settings', 'key', 'logo_file_id', { value: fileId })) {
    appendRow(env, 'Settings', { key: 'logo_file_id', value: fileId, public: 'TRUE' });
  }
}

function trashOld(env: ShopEnv, action: string, fileId: string): void {
  if (!fileId) return;
  try {
    env.drive.trash(fileId);
  } catch {
    // BakeDesk can only trash files it made; a logo added by hand stays where it is.
    logLine(env, 'warn', action, `The old logo (${fileId}) couldn't be moved to the trash. Remove it in Drive if you don't need it.`);
  }
}

/** Saves the logo in the shop's Drive folder, points Settings at it and trashes the logo it replaced. */
export function uploadLogo(payload: unknown, env: ShopEnv): SettingsData {
  const { image } = parsePayload(settingsUploadLogoPayload, payload);
  const png = PNG_BASE64.test(image);
  const folderId = env.withLock(() => shopFolder(env, 'drive_root_id', []));
  const fileId = env.drive.saveImage(folderId, png ? 'logo.png' : 'logo.jpg', image, png ? 'image/png' : 'image/jpeg');
  let oldFileId = '';
  try {
    env.withLock(() => {
      oldFileId = readSetting(env, 'logo_file_id');
      setLogo(env, fileId);
    });
  } catch (error) {
    env.drive.trash(fileId);
    throw error;
  }
  if (oldFileId !== fileId) trashOld(env, 'settings.uploadLogo', oldFileId);
  clearStorefrontCache(env);
  return getSettings(env);
}

export function removeLogo(_payload: unknown, env: ShopEnv): SettingsData {
  let oldFileId = '';
  env.withLock(() => {
    oldFileId = readSetting(env, 'logo_file_id');
    setLogo(env, '');
  });
  trashOld(env, 'settings.removeLogo', oldFileId);
  clearStorefrontCache(env);
  return getSettings(env);
}
