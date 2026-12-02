/** BakeDesk's folders in the baker's Drive (plan Section 7). Folder IDs live in Settings; nothing searches Drive by name. */
import type { ShopEnv } from './Env';
import { appendRow, updateRow } from './Table';

export function readSetting(env: ShopEnv, key: string): string {
  return (env.tabs.readRows('Settings').find((row) => (row.key ?? '').trim() === key)?.value ?? '').trim();
}

export function writeSetting(env: ShopEnv, key: string, value: string): void {
  if (!updateRow(env, 'Settings', 'key', key, { value })) appendRow(env, 'Settings', { key, value, public: 'FALSE' });
}

/**
 * The folder saved under `settingKey`, making `BakeDesk - {shop}/{path...}` first when Settings has no usable
 * one (the first use, or the baker trashed it). Call inside the script lock.
 */
export function shopFolder(env: ShopEnv, settingKey: string, path: readonly string[]): string {
  const saved = readSetting(env, settingKey);
  if (saved && env.drive.folderUsable(saved)) return saved;
  let folder = readSetting(env, 'drive_root_id');
  if (!folder || !env.drive.folderUsable(folder)) {
    folder = env.drive.createFolder(`BakeDesk - ${readSetting(env, 'business_name') || 'Your shop'}`, null);
    writeSetting(env, 'drive_root_id', folder);
  }
  for (const name of path) folder = env.drive.createFolder(name, folder);
  writeSetting(env, settingKey, folder);
  return folder;
}
