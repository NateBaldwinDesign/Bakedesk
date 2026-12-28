/**
 * A read-only check of every Drive file and folder the shop points to (ACCOUNT-MOVE-01). The script can only open
 * files made while it ran as the same Google account (`drive.file`), so after the live script changes account some
 * older files may be out of its reach. This lists them; it changes nothing.
 */
import { goodPhotoCellSchema } from '../../src/logic/goodPhotos';
import type { ShopEnv } from './Env';

export interface FileCheckGroup {
  label: string;
  opens: number;
  /** What each unreachable file belongs to: a good, a drop, an order number or a folder name. */
  blocked: string[];
}

interface FileRef {
  id: string;
  owner: string;
  folder: boolean;
}

const SHOP_FOLDERS: Record<string, string> = {
  drive_root_id: 'Main shop folder',
  drive_goods_id: 'Goods',
  drive_customer_photos_id: 'Customer inspiration',
  drive_storefront_id: 'Storefront',
  drive_storefront_drops_id: 'Drops',
  drive_storefront_gallery_id: 'Gallery',
  drive_blog_id: 'Blog',
  drive_backups_id: 'Backups',
};

export const ids = (text: string | undefined): string[] =>
  (text ?? '').split(',').map((id) => id.trim()).filter((id) => id !== '');

export function goodPhotoIds(row: Record<string, string | undefined>): string[] {
  const parsed = goodPhotoCellSchema.safeParse(row.images_json ?? '');
  const listed = parsed.success && parsed.data ? parsed.data.map((photo) => photo.fileId).filter((id) => id !== '') : [];
  return listed.length > 0 ? listed : ids(row.image_file_id);
}

function gather(env: ShopEnv): Record<string, FileRef[]> {
  const settings = env.tabs.readRows('Settings');
  const goods = env.tabs.readRows('Goods');
  const name = (text: string | undefined, fallback: string) => text?.trim() || fallback;
  return {
    'Shop folders': settings
      .filter((row) => (row.key ?? '') in SHOP_FOLDERS)
      .flatMap((row) => ids(row.value).map((id) => ({ id, owner: SHOP_FOLDERS[row.key ?? ''] ?? '', folder: true }))),
    'Recipe Docs': goods.flatMap((row) => ids(row.recipe_doc_id).map((id) => ({ id, owner: name(row.name, 'A good'), folder: false }))),
    'Goods photos': goods.flatMap((row) => goodPhotoIds(row).map((id) => ({ id, owner: name(row.name, 'A good'), folder: false }))),
    'Goods folders': goods.flatMap((row) =>
      [...ids(row.folder_id), ...ids(row.photos_folder_id)].map((id) => ({ id, owner: name(row.name, 'A good'), folder: true })),
    ),
    'Storefront pictures': settings
      .filter((row) => (row.key ?? '').endsWith('_file_id'))
      .flatMap((row) => ids(row.value).map((id) => ({ id, owner: row.key ?? '', folder: false }))),
    'Drop photos': env.tabs.readRows('Drops').flatMap((row) => ids(row.photo_file_id).map((id) => ({ id, owner: name(row.name, 'A drop'), folder: false }))),
    'Gallery photos': env.tabs.readRows('Gallery').flatMap((row) => ids(row.image_file_id).map((id) => ({ id, owner: 'Gallery', folder: false }))),
    'Customer inspiration photos': env.tabs
      .readRows('Orders')
      .flatMap((row) => ids(row.photo_file_ids).map((id) => ({ id, owner: name(row.order_number, 'An order'), folder: false }))),
    Receipts: env.tabs
      .readRows('Orders')
      .flatMap((row) => ids(row.receipt_pdf_file_id).map((id) => ({ id, owner: name(row.order_number, 'An order'), folder: false }))),
  };
}

export function checkShopFiles(env: ShopEnv): FileCheckGroup[] {
  return Object.entries(gather(env)).map(([label, refs]) => {
    let opens = 0;
    const blocked: string[] = [];
    for (const ref of refs) {
      const usable = ref.folder ? env.drive.folderUsable(ref.id) : env.drive.fileUsable(ref.id);
      if (usable) opens += 1;
      else if (!blocked.includes(ref.owner)) blocked.push(ref.owner);
    }
    return { label, opens, blocked };
  });
}

export function describeFileCheck(groups: readonly FileCheckGroup[], runAs: string): string {
  const lines = groups
    .filter((group) => group.opens > 0 || group.blocked.length > 0)
    .map((group) =>
      group.blocked.length === 0
        ? `${group.label}: ${group.opens} open`
        : `${group.label}: ${group.opens} open; can’t open the ones for ${group.blocked.join(', ')}`,
    );
  const allOpen = groups.every((group) => group.blocked.length === 0);
  return [
    `Checked as ${runAs}. Nothing was changed.`,
    allOpen ? 'The script can open every file the shop uses.' : 'Some files can’t be opened by the script while it runs as this account:',
    ...lines,
  ].join('\n');
}
