import { describe, expect, it } from 'vitest';
import { checkShopFiles, describeFileCheck } from './FileCheck';
import { makeTestEnv, type TestEnv } from './testEnv';
import { runSetup } from './Setup';
import { appendRow, updateRow } from './Table';
import { writeSetting } from './DriveFolders';

/** A shop where some files were made by the script under this account and some are out of its reach. */
function mixedShop(): TestEnv {
  const env = makeTestEnv();
  runSetup(env, 'test');
  const mine = (name: string, folder = false) => {
    const id = folder ? env.drive.createFolder(name, null) : env.drive.saveImage('x', name, '');
    return id;
  };
  const doc = env.drive.createDoc('x', 'Cookie recipe', '<p>Cookies</p>');
  writeSetting(env, 'drive_root_id', mine('BakeDesk - Shop', true));
  writeSetting(env, 'drive_goods_id', 'old_account_goods_folder');
  writeSetting(env, 'logo_file_id', mine('logo.png'));
  appendRow(env, 'Goods', {
    good_id: 'g1', name: 'Cookies', recipe_doc_id: doc, images_json: JSON.stringify([{ fileId: mine('c.jpg'), url: 'https://x' }]),
    folder_id: mine('Cookies', true),
  });
  appendRow(env, 'Goods', {
    good_id: 'g2', name: 'Pie', recipe_doc_id: 'old_account_pie_doc', image_file_id: 'old_account_pie_photo', image_url: 'https://y',
    folder_id: 'old_account_pie_folder',
  });
  appendRow(env, 'Drops', { drop_id: 'd1', name: 'Holiday', photo_file_id: 'old_account_drop_photo' });
  appendRow(env, 'Orders', { order_id: 'o1', order_number: '2026-0001', photo_file_ids: `${mine('a.jpg')},old_account_cake_photo` });
  updateRow(env, 'Settings', 'key', 'business_name', { value: 'Annathan Farms' });
  return env;
}

describe('checkShopFiles (read-only)', () => {
  it('counts, for each kind of file, how many the script can open and names the ones it cannot', () => {
    const env = mixedShop();
    const before = JSON.stringify([...env.files.entries()]);
    const result = checkShopFiles(env);
    expect(JSON.stringify([...env.files.entries()])).toBe(before);

    const group = (label: string) => result.find((item) => item.label === label);
    expect(group('Recipe Docs')).toEqual({ label: 'Recipe Docs', opens: 1, blocked: ['Pie'] });
    expect(group('Goods photos')).toEqual({ label: 'Goods photos', opens: 1, blocked: ['Pie'] });
    expect(group('Goods folders')).toEqual({ label: 'Goods folders', opens: 1, blocked: ['Pie'] });
    expect(group('Shop folders')).toEqual({ label: 'Shop folders', opens: 1, blocked: ['Goods'] });
    expect(group('Storefront pictures')?.opens).toBe(1);
    expect(group('Drop photos')).toEqual({ label: 'Drop photos', opens: 0, blocked: ['Holiday'] });
    expect(group('Customer inspiration photos')).toEqual({ label: 'Customer inspiration photos', opens: 1, blocked: ['2026-0001'] });
  });

  it('writes a plain-English report naming the account the script ran as', () => {
    const env = mixedShop();
    const report = describeFileCheck(checkShopFiles(env), 'shop@example.com');
    expect(report).toContain('Checked as shop@example.com. Nothing was changed.');
    expect(report).toContain('Recipe Docs: 1 open; can’t open the ones for Pie');
    expect(report).toContain('Drop photos: 0 open; can’t open the ones for Holiday');
  });

  it('says so when every file opens', () => {
    const env = makeTestEnv();
    runSetup(env, 'test');
    const report = describeFileCheck(checkShopFiles(env), 'shop@example.com');
    expect(report).toContain('The script can open every file the shop uses.');
  });
});
