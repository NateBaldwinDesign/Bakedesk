/** The public storefront (plan Section 10.1, P5-T01): everything customers see, kept in the script cache for a minute. */
import { z } from 'zod';
import { bannerShowing } from '../../src/logic/banner';
import { DRIVE_FILE_ID, drivePhotoUrl } from '../../src/logic/drive';
import { stockLeft } from '../../src/logic/availability';
import type { Drop } from '../../src/logic/dropContracts';
import { dropGood, dropState, lockedGoodIds } from '../../src/logic/drops';
import type { Order } from '../../src/logic/model';
import { boolCell } from '../../src/logic/sheetCells';
import {
  socialLinkSchema,
  storefrontDataSchema,
  type Ordering,
  type PublicDrop,
  type PublicGood,
  type StorefrontData,
} from '../../src/logic/storefrontContracts';
import type { GoodRecord } from '../../src/logic/goodsContracts';
import type { ShopEnv } from './Env';
import { readGoods } from './Goods';
import { droppedQty, readDrops } from './Drops';
import { bookedOrders, readQuestions } from './OrderEditor';
import { readRules, shopToday } from './Schedule';
import { readSettings, shopAccent, STOREFRONT_CACHE_KEY } from './Settings';
import { listCategories, listFaq } from './SetupData';
import { shopTheme } from './Theme';

/** The owner chose one minute, so edits typed straight into the Sheet show up soon (P5-T01). */
export const STOREFRONT_CACHE_SECONDS = 60;
/** CacheService refuses values over 100 KB. */
const MAX_CACHED_CHARS = 90_000;

const yes = (text: string | undefined) => boolCell.safeParse(text ?? '').data ?? false;
const photoUrl = (fileId: string | undefined) => (fileId && DRIVE_FILE_ID.test(fileId.trim()) ? drivePhotoUrl(fileId.trim()) : '');
const httpsOnly = (url: string) => (/^https:\/\/\S+$/.test(url.trim()) ? url.trim() : '');

function socialLinks(text: string | undefined) {
  try {
    const parsed = z.array(socialLinkSchema).safeParse(JSON.parse(text || '[]'));
    return parsed.success ? parsed.data.filter((link) => httpsOnly(link.url) !== '') : [];
  } catch {
    return [];
  }
}

function publicGood(good: GoodRecord): PublicGood {
  return {
    goodId: good.goodId,
    name: good.name,
    categoryId: good.categoryId,
    priceType: good.priceType,
    price: good.price,
    unitLabel: good.unitLabel,
    minQty: good.minQty,
    maxQty: good.maxQty,
    qtyStep: good.qtyStep,
    options: good.options,
    availableDates: good.availableDates,
    availableWeekdays: good.availableWeekdays,
    stockMode: good.stockMode,
    description: good.description,
    allergens: good.allergens,
    imageUrl: httpsOnly(good.imageUrl),
    featured: good.featured,
    allowInspirationPhotos: good.allowInspirationPhotos,
    stockLeft: good.stockMode === 'total' ? Math.max(0, good.stock ?? 0) : null,
    dailyStock: good.stockMode === 'per_date' ? Math.max(0, good.stock ?? 0) : null,
  };
}

/** The goods a drop sells, with its limits; `stockLeft` is the smallest of the good's stock and the drop's own count. */
function dropGoods(drop: Drop, goods: ReadonlyMap<string, GoodRecord>, booked: readonly Order[], ordered: Record<string, number>): PublicGood[] {
  return drop.goods.flatMap((item) => {
    const good = goods.get(item.goodId);
    if (!good) return [];
    const caps = [stockLeft(good, drop.pickupDate, booked), item.qty === null ? null : item.qty - (ordered[good.goodId] ?? 0)];
    const left = caps.filter((cap): cap is number => cap !== null);
    const sold = publicGood({ ...good, ...dropGood(good, item) });
    return [{ ...sold, stockMode: left.length > 0 ? 'total' : 'none', stockLeft: left.length > 0 ? Math.max(0, Math.min(...left)) : null, dailyStock: null }];
  });
}

/** Upcoming and open drops, soonest pickup first. */
function publicDrops(env: ShopEnv, drops: readonly Drop[], goods: ReadonlyMap<string, GoodRecord>, today: string): PublicDrop[] {
  const showing = drops.filter((drop) => dropState(drop, today) !== 'closed');
  if (showing.length === 0) return [];
  const booked = bookedOrders(env, '');
  const ordered = droppedQty(env);
  return showing
    .map((drop) => ({
      dropId: drop.dropId,
      name: drop.name,
      message: drop.message,
      state: dropState(drop, today) === 'open' ? ('open' as const) : ('upcoming' as const),
      opensOn: drop.opensOn,
      closesOn: drop.closesOn,
      pickupDate: drop.pickupDate,
      goods: dropGoods(drop, goods, booked, ordered.get(drop.dropId) ?? {}),
    }))
    .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate));
}

/** What the request form needs to offer only open days. Counts only, never who ordered. */
function ordering(env: ShopEnv, settings: Record<string, string>): Ordering {
  const today = shopToday(env, settings);
  const days = new Map<string, { orders: number; goods: Record<string, number> }>();
  for (const order of bookedOrders(env, '')) {
    if (order.status === 'Canceled' || order.dueDate < today) continue;
    const day = days.get(order.dueDate) ?? { orders: 0, goods: {} };
    day.orders += 1;
    for (const line of order.lines) {
      if (line.goodId) day.goods[line.goodId] = (day.goods[line.goodId] ?? 0) + line.qty;
    }
    days.set(order.dueDate, day);
  }
  return {
    today,
    rules: readRules(env, settings),
    booked: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, day]) => ({ date, ...day })),
    questions: readQuestions(env).rows,
    pickupAddress: settings.default_pickup_address ?? '',
    deliveryOn: yes(settings.delivery_on),
    termsText: settings.terms_text ?? '',
    termsRequired: yes(settings.terms_required),
  };
}

function buildStorefront(env: ShopEnv): StorefrontData {
  const settings = readSettings(env);
  const { accentColor } = shopAccent(env, settings);
  const today = shopToday(env, settings);
  const drops = readDrops(env, 'storefront.get');
  const locked = lockedGoodIds(drops, today);
  const sellable = new Map(
    readGoods(env, 'storefront.get')
      .rows.filter((good) => good.status === 'Active' && good.sellable)
      .map((good) => [good.goodId, good]),
  );
  const announcement = bannerShowing(
    {
      on: yes(settings.announcement_on),
      text: settings.announcement_text ?? '',
      from: (settings.announcement_from ?? '').trim(),
      until: (settings.announcement_until ?? '').trim(),
    },
    today,
  );
  return {
    shop: {
      name: (settings.business_name ?? '').trim() || env.shopName(),
      tagline: settings.tagline ?? '',
      announcement,
      paused: yes(settings.paused),
      currency: settings.currency || 'USD',
      logoUrl: photoUrl(settings.logo_file_id),
      coverUrl: photoUrl(settings.cover_file_id),
      aboutText: settings.about_text ?? '',
      aboutImageUrl: photoUrl(settings.about_image_file_id),
      policiesText: settings.policies_text ?? '',
      contactEmail: settings.contact_email ?? '',
      contactPhone: settings.contact_phone ?? '',
      socialLinks: socialLinks(settings.social_links_json),
    },
    theme: shopTheme(env, accentColor),
    categories: listCategories(env)
      .categories.filter((category) => category.active)
      .map(({ categoryId, name, description }) => ({ categoryId, name, description })),
    goods: [...sellable.values()].filter((good) => !locked.has(good.goodId)).map(publicGood),
    faq: listFaq(env)
      .faq.filter((item) => item.active && item.question.trim() !== '')
      .map(({ faqId, question, answer }) => ({ faqId, question, answer })),
    ordering: ordering(env, settings),
    drops: publicDrops(env, drops, sellable, today),
  };
}

function cachedStorefront(env: ShopEnv): StorefrontData | null {
  const text = env.cache.get(STOREFRONT_CACHE_KEY);
  if (text === null) return null;
  try {
    const parsed = storefrontDataSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function getStorefront(env: ShopEnv): StorefrontData {
  const hit = cachedStorefront(env);
  if (hit) return hit;
  const data = buildStorefront(env);
  const text = JSON.stringify(data);
  if (text.length <= MAX_CACHED_CHARS) env.cache.put(STOREFRONT_CACHE_KEY, text, STOREFRONT_CACHE_SECONDS);
  return data;
}
