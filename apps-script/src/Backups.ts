/**
 * Weekly copies of the shop's Sheet in the Backups folder (P6-T02, plan Section 7). Run by the weekly trigger
 * and by Back up now. Only BakeDesk's own backups are ever trashed, and the trash keeps them 30 days.
 */
import { dateInTimezone } from '../../src/logic/availability';
import type { BackupRunData } from '../../src/logic/backupContracts';
import { TAB_NAMES } from '../../src/logic/schema';
import { shopFolder, writeSetting } from './DriveFolders';
import type { BackupTab, ShopEnv } from './Env';

export const BACKUPS_KEPT = 4;
const NAME_START = 'BakeDesk backup ';
/** Sign-in records stay out of backups: they only matter to the live Sheet. */
const SKIPPED_TABS = new Set<string>(['Sessions']);

function sheetTabs(env: ShopEnv): BackupTab[] {
  return TAB_NAMES.filter((tab) => !SKIPPED_TABS.has(tab)).flatMap((tab) => {
    const headers = env.tabs.headers(tab);
    if (headers === null) return [];
    const rows = env.tabs.readRows(tab).map((row) => headers.map((header) => row[header] ?? ''));
    return [{ title: tab, rows: [headers, ...rows] }];
  });
}

export function runBackup(env: ShopEnv): BackupRunData {
  return env.withLock(() => {
    const backedUpOn = dateInTimezone(env.now(), env.timezone());
    const folderId = shopFolder(env, 'drive_backups_id', ['Backups']);
    const name = `${NAME_START}${backedUpOn}`;
    const fileId = env.drive.createSheet(folderId, name, sheetTabs(env));

    const older = env.drive
      .listFiles(folderId)
      .filter((file) => file.id !== fileId && file.name.startsWith(NAME_START))
      .sort((a, b) => b.createdTime.localeCompare(a.createdTime))
      .slice(BACKUPS_KEPT - 1);
    for (const file of older) env.drive.trash(file.id);

    writeSetting(env, 'backup_last_at', backedUpOn);
    return { fileId, name, backedUpOn, removed: older.length };
  });
}
