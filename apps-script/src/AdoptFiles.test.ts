import { describe, expect, it } from 'vitest';
import { adoptOldFiles, describeAdopt } from './AdoptFiles';
import { readSetting, writeSetting } from './DriveFolders';
import { runSetup } from './Setup';
import { appendRow } from './Table';
import { makeTestEnv, type DriveItem, type TestEnv } from './testEnv';

const OLD = 'oldAccountFile';

function oldItem(env: TestEnv, id: string, item: Partial<DriveItem> = {}): string {
  env.files.set(id, { name: id, parentId: 'oldFolder', folder: false, trashed: false, linkShared: true, otherOwner: true, ...item });
  return id;
}

/** A shop half-moved to a new account: some files belong to the old account, some to this one. */
function halfMovedShop(): TestEnv {
  const env = makeTestEnv();
  runSetup(env, 'test');
  writeSetting(env, 'drive_root_id', env.drive.createFolder('BakeDesk - Shop', null));
  writeSetting(env, 'drive_storefront_id', env.drive.createFolder('Storefront', readSetting(env, 'drive_root_id')));
  writeSetting(env, 'drive_storefront_gallery_id', oldItem(env, `${OLD}GalleryFolder`, { folder: true }));
  writeSetting(env, 'logo_file_id', oldItem(env, `${OLD}Logo000000`));
  const mine = env.drive.saveImage('x', 'mine.jpg', '');
  writeSetting(env, 'cover_file_id', mine);
  appendRow(env, 'Goods', {
    good_id: 'g1',
    name: 'Grinch Cookies',
    folder_id: oldItem(env, `${OLD}GrinchFolder`, { folder: true }),
    photos_folder_id: oldItem(env, `${OLD}GrinchPhotos`, { folder: true }),
    recipe_doc_id: oldItem(env, `${OLD}GrinchDoc00`, { linkShared: false, content: '<p>Grinch</p>' }),
    recipe_url: `https://docs.google.com/document/d/${OLD}GrinchDoc00/edit`,
    images_json: JSON.stringify([
      { fileId: `${OLD}GrinchPhoto1`, url: `https://drive.google.com/thumbnail?id=${OLD}GrinchPhoto1&sz=w1000` },
      { fileId: mine, url: 'https://example.com/mine.jpg' },
    ]),
    image_file_id: `${OLD}GrinchPhoto1`,
    image_url: `https://drive.google.com/thumbnail?id=${OLD}GrinchPhoto1&sz=w1000`,
  });
  oldItem(env, `${OLD}GrinchPhoto1`);
  appendRow(env, 'Goods', { good_id: 'g2', name: 'Eggs', image_file_id: `${OLD}EggsPhoto00`, image_url: `https://lh3.googleusercontent.com/d/${OLD}EggsPhoto00=w1000` });
  oldItem(env, `${OLD}EggsPhoto00`);
  appendRow(env, 'Drops', { drop_id: 'd1', name: 'Holiday', photo_file_id: mine });
  appendRow(env, 'Gallery', { gallery_id: 'p1', image_file_id: oldItem(env, `${OLD}GalleryPic00`) });
  return env;
}

const good = (env: TestEnv, id: string) => env.tabs.readRows('Goods').find((row) => row.good_id === id) ?? {};
const ownedHere = (env: TestEnv, id: string | undefined) => !!id && env.drive.ownedByMe(id) && !id.startsWith(OLD);

describe('adoptOldFiles (ACCOUNT-MOVE-01)', () => {
  it('copies every file the old account owns into this account’s folders and points the Sheet at the copies', () => {
    const env = halfMovedShop();
    const result = adoptOldFiles(env);

    const grinch = good(env, 'g1');
    expect(ownedHere(env, grinch.recipe_doc_id)).toBe(true);
    expect(env.files.get(grinch.recipe_doc_id ?? '')).toMatchObject({ name: 'Recipe: Grinch Cookies', linkShared: false, content: '<p>Grinch</p>' });
    expect(grinch.recipe_url).toBe(`https://docs.google.com/document/d/${grinch.recipe_doc_id}/edit`);
    expect(ownedHere(env, grinch.folder_id)).toBe(true);
    expect(env.files.get(grinch.recipe_doc_id ?? '')?.parentId).toBe(grinch.folder_id);

    const photos = JSON.parse(grinch.images_json ?? '[]') as { fileId: string; url: string }[];
    const copy = photos[0]?.fileId ?? '';
    expect(ownedHere(env, copy)).toBe(true);
    expect(env.files.get(copy)).toMatchObject({ linkShared: true, parentId: grinch.photos_folder_id });
    expect(photos[0]?.url).toBe(`https://drive.google.com/thumbnail?id=${copy}&sz=w1000`);
    expect(photos[1]?.url).toBe('https://example.com/mine.jpg');
    expect(grinch.image_file_id).toBe(copy);
    expect(grinch.image_url).toBe(photos[0]?.url);

    const eggs = good(env, 'g2');
    expect(ownedHere(env, eggs.image_file_id)).toBe(true);
    expect(eggs.image_url).toBe(`https://lh3.googleusercontent.com/d/${eggs.image_file_id}=w1000`);

    expect(ownedHere(env, readSetting(env, 'logo_file_id'))).toBe(true);
    const gallery = readSetting(env, 'drive_storefront_gallery_id');
    expect(ownedHere(env, gallery)).toBe(true);
    const picture = env.tabs.readRows('Gallery')[0]?.image_file_id ?? '';
    expect(ownedHere(env, picture)).toBe(true);
    expect(env.files.get(picture)?.parentId).toBe(gallery);

    expect(result.copied).toEqual({ 'recipe Docs': 1, 'goods photos': 2, 'storefront pictures': 1, 'drop photos': 0, 'gallery photos': 1 });
    expect(result.failed).toEqual([]);
  });

  it('leaves the old files and this account’s own files untouched', () => {
    const env = halfMovedShop();
    const mine = readSetting(env, 'cover_file_id');
    adoptOldFiles(env);
    expect(readSetting(env, 'cover_file_id')).toBe(mine);
    expect(env.tabs.readRows('Drops')[0]?.photo_file_id).toBe(mine);
    expect([...env.files.entries()].filter(([id, item]) => id.startsWith(OLD) && !item.trashed)).toHaveLength(8);
  });

  it('does nothing more when run again', () => {
    const env = halfMovedShop();
    adoptOldFiles(env);
    const files = env.files.size;
    const again = adoptOldFiles(env);
    expect(env.files.size).toBe(files);
    expect(Object.values(again.copied).every((count) => count === 0)).toBe(true);
    expect(again.folders).toBe(0);
  });

  it('lists a file it can’t copy and carries on with the rest', () => {
    const env = halfMovedShop();
    appendRow(env, 'Goods', { good_id: 'g3', name: 'Pie', recipe_doc_id: `${OLD}NotShared00` });
    const result = adoptOldFiles(env);
    expect(good(env, 'g3').recipe_doc_id).toBe(`${OLD}NotShared00`);
    expect(result.failed).toEqual([expect.stringContaining('Recipe Doc for Pie')]);
    expect(ownedHere(env, good(env, 'g1').recipe_doc_id)).toBe(true);
  });

  it('writes a plain-English report', () => {
    expect(describeAdopt({ copied: { 'recipe Docs': 2, 'goods photos': 0 }, folders: 3, failed: [] }, 'shop@example.com')).toBe(
      'Ran as shop@example.com. Copied 2 recipe Docs and replaced 3 old folders. The old files were left where they were.\nEverything the shop uses now belongs to this account.',
    );
    expect(describeAdopt({ copied: {}, folders: 0, failed: ['Recipe Doc for Pie: not found'] }, 'shop@example.com')).toContain(
      'Couldn’t copy:\nRecipe Doc for Pie: not found',
    );
  });
});
