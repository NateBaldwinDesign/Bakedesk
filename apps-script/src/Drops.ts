/**
 * Drops (BK-02, D-082): `drops.list` and `drops.save` for the baker, plus the reads the storefront and
 * `order.submit` use. A drop sells chosen goods for one pickup day while it's open; its orders need the baker's review.
 */
import { z } from 'zod';
import { isMadeId } from '../../src/logic/newIds';
import {
  dropsListDataSchema,
  dropItemSchema,
  dropsRemovePhotoPayload,
  dropsSavePayload,
  dropsUploadPhotoPayload,
  type Drop,
  type DropColors,
  type DropsListData,
} from '../../src/logic/dropContracts';
import type { ShopTheme } from '../../src/logic/contracts';
import { dropDatesProblem, dropsOverlap, dropState, isDropSlug, withSlugs } from '../../src/logic/drops';
import { DROP_DELIVERY_CHOICES } from '../../src/logic/delivery';
import { pickupTimesProblem } from '../../src/logic/pickupTimes';
import { photoUrlFor } from '../../src/logic/drive';
import { heroIconsCell, heroIconsOf } from '../../src/logic/heroIcons';
import { boolCell, centsToDollars, dateCell, intCell, moneyCell, textCell, timeCell } from '../../src/logic/sheetCells';
import { ShopError, type ShopEnv } from './Env';
import { readGoods } from './Goods';
import { itemsByOrder, orderRow, paymentRow } from './Orders';
import { shopToday } from './Schedule';
import { clearStorefrontCache, readSettings } from './Settings';
import { shopFolder } from './DriveFolders';
import { resolveBackground } from '../../src/logic/theme';
import { normalizeAccent, normalizeTint, shopTheme } from './Theme';
import { addSelfAddedColumns, appendRow, logLine, logSkipped, newId, parsePayload, readTable, updateRow } from './Table';

const goodsCell = textCell.transform((text, ctx) => {
  try {
    const parsed = z.array(dropItemSchema).safeParse(JSON.parse(text || '[]'));
    if (parsed.success) return parsed.data;
  } catch {
    // Reported below.
  }
  ctx.addIssue({ code: 'custom', message: 'goods_json isn’t a list of goods BakeDesk can read' });
  return z.NEVER;
});

const dropRow = z.object({
  drop_id: textCell.pipe(z.string().min(1, 'is empty')),
  name: textCell,
  message: textCell,
  pickup_date: dateCell.pipe(z.string({ message: 'needs a pickup date' })),
  opens_on: dateCell.pipe(z.string({ message: 'needs an opening date' })),
  closes_on: dateCell.pipe(z.string({ message: 'needs a closing date' })),
  goods_json: goodsCell,
  ended: boolCell,
  photo_file_id: textCell,
  accent_color: textCell,
  tint_color: textCell,
  exact_buttons_light: boolCell,
  exact_buttons_dark: boolCell,
  // Optional so drops still read before setup adds the column.
  secondary_color: z.string().optional().transform((text) => (text ?? '').trim()),
  hero_icons: z.string().optional(),
  is_test: z.string().optional().transform((text) => boolCell.safeParse(text ?? '').data ?? false),
  hide_farmstand: z.string().optional().transform((text) => boolCell.safeParse(text ?? '').data ?? false),
  pickup_from: z.string().default('').pipe(timeCell),
  pickup_until: z.string().default('').pipe(timeCell),
  own_pickup_instructions: z.string().default('').pipe(boolCell),
  pickup_instructions: z.string().default('').pipe(textCell),
  delivery: z.string().default('').transform((text) => DROP_DELIVERY_CHOICES.find((choice) => choice === text.trim().toLowerCase()) ?? 'shop'),
  delivery_fee: z.string().default('').pipe(moneyCell),
  delivery_limit: z.string().default('').pipe(intCell),
  delivery_from: z.string().default('').pipe(timeCell),
  delivery_until: z.string().default('').pipe(timeCell),
  slug: z.string().optional().transform((text) => { const slug = (text ?? '').trim(); return isDropSlug(slug) ? slug : ''; }),
});

/** The drop's own colors from its row (DR-02). A blank or unreadable accent means the shop's colors. */
function rowColors(row: z.infer<typeof dropRow>): DropColors | null {
  const accent = normalizeAccent(row.accent_color);
  if (accent === null) return null;
  return { accent, tint: normalizeTint(row.tint_color) ?? 'none', exactLight: row.exact_buttons_light, exactDark: row.exact_buttons_dark, secondary: normalizeTint(row.secondary_color) ?? 'none' };
}

/** The theme built from a drop's own colors, or null when it uses the shop's (DR-02). It keeps the shop's background lightness and card contrast (D-147). */
export function dropTheme(env: ShopEnv, drop: Drop, settings: Record<string, string>): ShopTheme | null {
  const colors = drop.colors;
  if (!colors) return null;
  const exact = { light: colors.exactLight, dark: colors.exactDark };
  return shopTheme(env, colors.accent, colors.tint, exact, colors.secondary, resolveBackground(settings));
}

/** Every drop the Sheet holds, newest pickup first. Rows BakeDesk can't read are noted in the Log. */
export function readDrops(env: ShopEnv, action: string): Drop[] {
  const read = readTable(env, 'Drops', dropRow);
  logSkipped(env, action, read);
  const drops = read.rows
    .map((row) => ({
      dropId: row.drop_id,
      name: row.name,
      message: row.message,
      pickupDate: row.pickup_date,
      opensOn: row.opens_on,
      closesOn: row.closes_on,
      goods: row.goods_json,
      ended: row.ended,
      photoUrl: photoUrlFor(row.photo_file_id),
      colors: rowColors(row),
      heroIcons: heroIconsOf(row.hero_icons),
      test: row.is_test,
      hideFarmstand: row.hide_farmstand,
      slug: row.slug,
      pickupFrom: row.pickup_from ?? '',
      pickupUntil: row.pickup_until ?? '',
      ownPickupInstructions: row.own_pickup_instructions,
      pickupInstructions: row.pickup_instructions,
      delivery: row.delivery,
      deliveryFee: row.delivery_fee,
      deliveryLimit: row.delivery_limit,
      deliveryFrom: row.delivery_from ?? '',
      deliveryUntil: row.delivery_until ?? '',
    }))
    .sort((a, b) => b.pickupDate.localeCompare(a.pickupDate));
  return withSlugs(drops);
}

/** A test drop is open only in test mode, then whatever its dates until it's ended or its pickup day passes (TEST-01). */
export function dropOpen(drop: Drop, today: string, test: boolean): boolean {
  if (drop.test === true) return test && !drop.ended && drop.pickupDate >= today;
  return dropState(drop, today) === 'open';
}

/** The drops marked Test, whose test orders count toward their limits (TEST-01). */
export const testDropIds = (drops: readonly Drop[]): Set<string> => new Set(drops.filter((drop) => drop.test === true).map((drop) => drop.dropId));

/**
 * How many of each good the drop's orders hold, leaving out canceled ones. Test orders count only for drops still
 * marked Test (TEST-01), so a drop that goes live starts with its full amounts.
 */
export function droppedQty(env: ShopEnv, testDrops: ReadonlySet<string> = new Set()): Map<string, Record<string, number>> {
  const items = itemsByOrder(env);
  const byDrop = new Map<string, Record<string, number>>();
  for (const order of readTable(env, 'Orders', orderRow).rows) {
    if (order.drop_id === '' || order.status === 'Canceled') continue;
    if (order.is_test && !testDrops.has(order.drop_id)) continue;
    const counts = byDrop.get(order.drop_id) ?? {};
    for (const item of items.get(order.order_id) ?? []) {
      if (item.good_id !== '') counts[item.good_id] = (counts[item.good_id] ?? 0) + (item.qty ?? 0);
    }
    byDrop.set(order.drop_id, counts);
  }
  return byDrop;
}

/**
 * Each drop's total sales in cents: the recorded payments on its orders, refunds subtracted, canceled orders
 * included (they keep any money not refunded). Test orders count only for drops still marked Test (DROP-SALES-01).
 */
export function dropSales(env: ShopEnv, testDrops: ReadonlySet<string>): Map<string, number> {
  const dropOf = new Map<string, string>();
  for (const order of readTable(env, 'Orders', orderRow).rows) {
    if (order.drop_id === '' || (order.is_test && !testDrops.has(order.drop_id))) continue;
    dropOf.set(order.order_id, order.drop_id);
  }
  const sales = new Map<string, number>();
  for (const payment of readTable(env, 'Payments', paymentRow).rows) {
    const dropId = dropOf.get(payment.order_id);
    if (dropId !== undefined) sales.set(dropId, (sales.get(dropId) ?? 0) + payment.amount);
  }
  return sales;
}

export function listDrops(env: ShopEnv): DropsListData {
  const drops = readDrops(env, 'drops.list');
  const testDrops = testDropIds(drops);
  const ordered = droppedQty(env, testDrops);
  const sales = dropSales(env, testDrops);
  return dropsListDataSchema.parse({
    drops: drops.map((drop) => ({ ...drop, ordered: ordered.get(drop.dropId) ?? {}, sales: sales.get(drop.dropId) ?? 0 })),
    today: shopToday(env, readSettings(env)),
  });
}

export function saveDrop(payload: unknown, env: ShopEnv): DropsListData {
  const input = parsePayload(dropsSavePayload, payload);
  const datesProblem = dropDatesProblem(input);
  if (datesProblem) throw new ShopError('BAD_REQUEST', datesProblem);
  env.withLock(() => {
    const goods = new Map(readGoods(env, 'drops.save').rows.map((good) => [good.goodId, good]));
    const seen = new Set<string>();
    for (const item of input.goods) {
      const good = goods.get(item.goodId);
      if (!good || good.status === 'Archived') throw new ShopError('BAD_REQUEST', 'One of the goods in this drop isn’t in your Goods anymore.');
      if (good.kind === 'addon') {
        throw new ShopError('BAD_REQUEST', `${good.name} is an add-on. It comes with the goods that offer it, so it can’t be in a drop on its own.`);
      }
      if (seen.has(item.goodId)) throw new ShopError('BAD_REQUEST', `${good.name} is in this drop twice.`);
      seen.add(item.goodId);
      if (good.priceType !== 'fixed' || good.price === null) {
        throw new ShopError('BAD_REQUEST', `${good.name} needs a set price to be in a drop, because customers pay right away.`);
      }
      if (item.minQty !== null && item.maxQty !== null && item.minQty > item.maxQty) {
        throw new ShopError('BAD_REQUEST', `The most for ${good.name} can’t be less than the least.`);
      }
    }
    const today = shopToday(env, readSettings(env));
    const drops = readDrops(env, 'drops.save');
    const existing = drops.find((drop) => drop.dropId === input.dropId);
    const adding = input.dropId !== '' && input.isNew === true && !existing;
    if (adding && !isMadeId('drop', input.dropId)) throw new ShopError('BAD_REQUEST', 'That new drop’s ID isn’t valid.');
    if (input.dropId !== '' && !existing && !adding) throw new ShopError('NOT_FOUND', 'That drop isn’t in your Sheet anymore.');
    // A test drop never shows to customers, so it can share goods and dates with real drops (TEST-01).
    if (!input.ended && input.test !== true) {
      for (const other of drops) {
        if (other.dropId === input.dropId || other.test === true || dropState(other, today) === 'closed') continue;
        const shared = other.goods.find((item) => seen.has(item.goodId));
        if (shared) {
          throw new ShopError('CONFLICT', `${goods.get(shared.goodId)?.name ?? 'A good'} is already in the drop “${other.name}”. A good can be in one drop at a time.`);
        }
      }
      // One drop at a time (DR-01): the storefront shows a single drop.
      const clash = drops.find(
        (other) => other.dropId !== input.dropId && other.test !== true && dropState(other, today) !== 'closed' && dropsOverlap(input, other),
      );
      if (clash) {
        throw new ShopError('CONFLICT', `These dates overlap “${clash.name}”. Run one drop at a time: open this one after that drop’s pickup day.`);
      }
    }
    // An app from before pickup times leaves them out, so the saved ones stay (DROP-PICKUP-01).
    const times = { pickupFrom: input.pickupFrom ?? existing?.pickupFrom ?? '', pickupUntil: input.pickupUntil ?? existing?.pickupUntil ?? '' };
    const timesProblem = pickupTimesProblem(times);
    if (timesProblem) throw new ShopError('BAD_REQUEST', timesProblem);
    // The same goes for the pickup instructions and delivery choices (DELIVERY-01).
    const deliveryTimes = { pickupFrom: input.deliveryFrom ?? existing?.deliveryFrom ?? '', pickupUntil: input.deliveryUntil ?? existing?.deliveryUntil ?? '' };
    const deliveryProblem = pickupTimesProblem(deliveryTimes);
    if (deliveryProblem) throw new ShopError('BAD_REQUEST', deliveryProblem.replace(/Pickup/g, 'Delivery'));
    const deliveryFee = input.deliveryFee === undefined ? (existing?.deliveryFee ?? null) : input.deliveryFee;
    const deliveryLimit = input.deliveryLimit === undefined ? (existing?.deliveryLimit ?? null) : input.deliveryLimit;
    addSelfAddedColumns(env, 'Drops');
    const slug = dropSlugFor(input, existing, drops);
    const now = env.now().toISOString();
    const values = {
      name: input.name,
      message: input.message,
      pickup_date: input.pickupDate,
      opens_on: input.opensOn,
      closes_on: input.closesOn,
      goods_json: JSON.stringify(input.goods),
      ended: input.ended,
      accent_color: input.colors ? (normalizeAccent(input.colors.accent) ?? '') : '',
      tint_color: input.colors ? (normalizeTint(input.colors.tint) ?? '') : '',
      exact_buttons_light: input.colors?.exactLight ?? false,
      exact_buttons_dark: input.colors?.exactDark ?? false,
      secondary_color: input.colors && input.colors.secondary !== 'none' ? input.colors.secondary.toUpperCase() : '',
      hero_icons: heroIconsCell(input.heroIcons),
      is_test: input.test === true,
      hide_farmstand: input.hideFarmstand === true,
      slug,
      pickup_from: times.pickupFrom,
      pickup_until: times.pickupUntil,
      own_pickup_instructions: input.ownPickupInstructions ?? existing?.ownPickupInstructions ?? false,
      pickup_instructions: input.pickupInstructions ?? existing?.pickupInstructions ?? '',
      delivery: input.delivery ?? existing?.delivery ?? 'shop',
      delivery_fee: deliveryFee === null ? '' : centsToDollars(deliveryFee),
      delivery_limit: deliveryLimit === null ? '' : deliveryLimit,
      delivery_from: deliveryTimes.pickupFrom,
      delivery_until: deliveryTimes.pickupUntil,
      updated_at: now,
    };
    if (existing) updateRow(env, 'Drops', 'drop_id', existing.dropId, values);
    else appendRow(env, 'Drops', { drop_id: adding ? input.dropId : newId(env, 'drop'), ...values, created_at: now });
    clearStorefrontCache(env);
  });
  return listDrops(env);
}

/**
 * The drop page's short name (SITE-02): the one the baker typed, else the saved one, so a rename keeps shared links
 * working, else one made from the name. Two drops never share one.
 */
function dropSlugFor(input: { dropId: string; name: string; pickupDate: string; slug?: string | undefined }, existing: Drop | undefined, drops: readonly Drop[]): string {
  const others = drops.filter((drop) => drop.dropId !== input.dropId);
  const typed = input.slug ?? '';
  if (typed !== '') {
    const owner = others.find((drop) => drop.slug === typed);
    if (owner) throw new ShopError('CONFLICT', `The drop “${owner.name}” already uses that page address. Choose a different one.`);
    return typed;
  }
  if (existing?.slug) return existing.slug;
  return withSlugs([...others, { name: input.name, pickupDate: input.pickupDate, slug: '' }]).at(-1)?.slug ?? '';
}

function sheetDrop(env: ShopEnv, dropId: string): { name: string; photoFileId: string } {
  const row = env.tabs.readRows('Drops').find((candidate) => candidate.drop_id?.trim() === dropId);
  if (!row) throw new ShopError('NOT_FOUND', 'That drop isn’t in your Sheet anymore. Refresh and try again.');
  return { name: row.name?.trim() ?? '', photoFileId: row.photo_file_id?.trim() ?? '' };
}

function trashOldPhoto(env: ShopEnv, action: string, fileId: string): void {
  if (!fileId) return;
  try {
    env.drive.trash(fileId);
  } catch {
    // BakeDesk can only trash files it made; a photo added by hand stays where it is.
    logLine(env, 'warn', action, `The old drop photo (${fileId}) couldn't be moved to the trash. Remove it in Drive if you don't need it.`);
  }
}

const photoName = (name: string, dropId: string) => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return `${slug || 'drop'}-${dropId}.jpg`;
};

/** Saves the photo behind the drop's storefront hero and trashes the one it replaces (DR-01). */
export function uploadDropPhoto(payload: unknown, env: ShopEnv): DropsListData {
  const { dropId, image } = parsePayload(dropsUploadPhotoPayload, payload);
  const { folderId, name } = env.withLock(() => ({
    name: photoName(sheetDrop(env, dropId).name, dropId),
    folderId: shopFolder(env, 'drops'),
  }));
  const fileId = env.drive.saveImage(folderId, name, image);
  let oldFileId = '';
  try {
    env.withLock(() => {
      oldFileId = sheetDrop(env, dropId).photoFileId;
      updateRow(env, 'Drops', 'drop_id', dropId, { photo_file_id: fileId, updated_at: env.now().toISOString() });
    });
  } catch (error) {
    env.drive.trash(fileId);
    throw error;
  }
  if (oldFileId !== fileId) trashOldPhoto(env, 'drops.uploadPhoto', oldFileId);
  clearStorefrontCache(env);
  return listDrops(env);
}

export function removeDropPhoto(payload: unknown, env: ShopEnv): DropsListData {
  const { dropId } = parsePayload(dropsRemovePhotoPayload, payload);
  let oldFileId = '';
  env.withLock(() => {
    oldFileId = sheetDrop(env, dropId).photoFileId;
    updateRow(env, 'Drops', 'drop_id', dropId, { photo_file_id: '', updated_at: env.now().toISOString() });
  });
  trashOldPhoto(env, 'drops.removePhoto', oldFileId);
  clearStorefrontCache(env);
  return listDrops(env);
}
