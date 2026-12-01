import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { settingsDataSchema } from '../../src/logic/contracts';
import { backupRunDataSchema } from '../../src/logic/backupContracts';
import { runBackup } from './Backups';
import { signedInShop } from './testEnv';

const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

async function shop() {
  const signedIn = await signedInShop();
  signedIn.env.tabs.appendRows('Goods', [{ good_id: 'g1', name: '=HYPERLINK("x")', price: '3' }]);
  return signedIn;
}

const backups = (env: Awaited<ReturnType<typeof shop>>['env']) =>
  [...env.files.entries()].filter(([, item]) => item.sheet !== undefined);

describe('backup.run', () => {
  it('copies every tab but the sign-in records into a private Sheet in the Backups folder', async () => {
    const { env, call } = await shop();
    const reply = call('backup.run');
    if (!reply.ok) throw new Error(reply.error.message);
    const data = backupRunDataSchema.parse(reply.data);
    expect(data).toMatchObject({ name: 'BakeDesk backup 2026-11-30', backedUpOn: '2026-11-30', removed: 0 });

    const file = env.files.get(data.fileId);
    const folder = env.files.get(file?.parentId ?? '');
    expect(folder?.name).toBe('Backups');
    expect(file?.linkShared).toBe(false);
    const titles = file?.sheet?.map((tab) => tab.title) ?? [];
    expect(titles).toContain('Orders');
    expect(titles).toContain('Settings');
    expect(titles).not.toContain('Sessions');
    const goods = file?.sheet?.find((tab) => tab.title === 'Goods');
    expect(goods?.rows[0]).toContain('good_id');
    expect(goods?.rows[1]).toContain('=HYPERLINK("x")');

    const settings = settingsDataSchema.parse((call('settings.get') as { data: unknown }).data).settings;
    expect(settings.backup_last_at).toBe('2026-11-30');
  });

  it('keeps the latest 4 backups and trashes older ones, never other files', async () => {
    const { env, call } = await shop();
    const first = backupRunDataSchema.parse((call('backup.run') as { data: unknown }).data);
    const folderId = env.files.get(first.fileId)?.parentId ?? null;
    env.files.set('baker_own_file', { name: 'My notes', parentId: folderId, folder: false, trashed: false, linkShared: false, createdTime: '2020-01-01T00:00:00Z' });
    for (let day = 1; day <= 4; day += 1) {
      env.clock.now = new Date(Date.UTC(2026, 11, day, 12));
      call('backup.run');
    }
    const kept = backups(env).filter(([, item]) => !item.trashed);
    expect(kept).toHaveLength(4);
    expect(env.files.get(first.fileId)?.trashed).toBe(true);
    expect(env.files.get('baker_own_file')?.trashed).toBe(false);
  });

  it('is for the signed-in owner only', async () => {
    const { handleRequest } = await import('./Main');
    const { env } = await shop();
    expect(errorOf(handleRequest(JSON.stringify({ action: 'backup.run' }), env))?.code).toBe('UNAUTHORIZED');
  });

  it('can run on a schedule without anyone signed in', async () => {
    const { env } = await shop();
    expect(runBackup(env).name).toBe('BakeDesk backup 2026-11-30');
  });
});
