/** The public storefront (plan Section 10.1, P5-T01): everything customers see, kept in the script cache for a minute. */
import { z } from 'zod';
import { bannerShowing } from '../../src/logic/banner';
import { photoUrlFor as photoUrl } from '../../src/logic/drive';
import { stockLeft } from '../../src/logic/availability';
import type { Drop } from '../../src/logic/dropContracts';
import { dropGood, lockedGoodIds, showingDrop } from '../../src/logic/drops';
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
import { readGoods, readIngredients } from './Goods';
import { droppedQty, dropTheme, readDrops } from './Drops';
import { bookedOrders, readQuestions } from './OrderEditor';
import { readRules, shopToday } from './Schedule';
import { readSettings, shopDisplayName, shopTheme, STOREFRONT_CACHE_KEY } from './Settings';
import { listCategories, listFaq, listTags } from './SetupData';
import { storefrontGallery } from './Gallery';
import { storefrontReviews } from './Reviews';

/** The owner chose one minute, so edits typed straight into the Sheet show up soon (P5-T01). */
export const STOREFRONT_CACHE_SECONDS = 60;
/** CacheService refuses values over 100 KB. */
const MAX_CACHED_CHARS = 90_000;

const yes = (text: string | undefined) => boolCell.safeParse(text ?? '').data ?? false;
/** On unless the baker turned it off; rows missing from older Sheets count as on. */
const notOff = (text: string | undefined) => (text ?? '').trim() === '' || (boolCell.safeParse(text).data ?? true);
const httpsOnly = (url: string) => (/^https:\/\/\S+$/.test(url.trim()) ? url.trim() : '');

function socialLinks(text: string | undefined) {
  try {
    const parsed = z.array(socialLinkSchema).safeParse(JSON.parse(text || '[]'));
    return parsed.success ? parsed.data.filter((link) => httpsOnly(link.url) !== '') : [];
  } catch {
    return [];
  }
}

/** What a good shares beyond its own row: its ingredient names and the tags that are turned on (BK-08). */
interface GoodExtras {
  ingredients: ReadonlyMap<string, string[]>;
  activeTags: ReadonlySet<string>;
}

/** Each good's ingredient names in recipe order, without amounts, notes or repeats. */
function ingredientNames(env: ShopEnv): Map<string, string[]> {
  const names = new Map<string, string[]>();
  for (const line of readIngredients(env, 'storefront.get')) {
    const list = names.get(line.goodId) ?? [];
    if (!list.includes(line.ingredient)) list.push(line.ingredient);
    names.set(line.goodId, list);
  }
  return names;
}

function publicGood(good: GoodRecord, extras: GoodExtras): PublicGood {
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
    tagIds: good.tagIds.filter((tagId) => extras.activeTags.has(tagId)),
    ingredients: good.showIngredients ? (extras.ingredients.get(good.goodId) ?? []) : [],
  };
}

/** The goods a drop sells, with its limits; `stockLeft` is the smallest of the good's stock and the drop's own count. */
function dropGoods(
  drop: Drop,
  goods: ReadonlyMap<string, GoodRecord>,
  booked: readonly Order[],
  ordered: Record<string, number>,
  extras: GoodExtras,
): PublicGood[] {
  return drop.goods.flatMap((item) => {
    const good = goods.get(item.goodId);
    if (!good) return [];
    const caps = [stockLeft(good, drop.pickupDate, booked), item.qty === null ? null : item.qty - (ordered[good.goodId] ?? 0)];
    const left = caps.filter((cap): cap is number => cap !== null);
    const sold = publicGood({ ...good, ...dropGood(good, item) }, extras);
    return [{ ...sold, stockMode: left.length > 0 ? 'total' : 'none', stockLeft: left.length > 0 ? Math.max(0, Math.min(...left)) : null, dailyStock: null }];
  });
}

/** The one drop the storefront is about (DR-01): the open drop, else the next to open, else none. */
function publicDrops(env: ShopEnv, drops: readonly Drop[], goods: ReadonlyMap<string, GoodRecord>, today: string, extras: GoodExtras): PublicDrop[] {
  const showing = showingDrop(drops, today);
  if (!showing) return [];
  const { drop, state } = showing;
  const sold = dropGoods(drop, goods, bookedOrders(env, ''), droppedQty(env).get(drop.dropId) ?? {}, extras);
  const selling = new Set(sold.map((good) => good.goodId));
  return [
    {
      dropId: drop.dropId,
      name: drop.name,
      message: drop.message,
      state,
      opensOn: drop.opensOn,
      closesOn: drop.closesOn,
      pickupDate: drop.pickupDate,
      goods: sold,
      photoUrl: drop.photoUrl,
      featured: drop.goods.filter((item) => item.featured && selling.has(item.goodId)).map((item) => item.goodId),
      theme: dropTheme(env, drop),
    },
  ];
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
    requestsOn: yes(settings.storefront_requests),
    termsText: settings.terms_text ?? '',
    termsRequired: yes(settings.terms_required),
  };
}

function buildStorefront(env: ShopEnv): StorefrontData {
  const settings = readSettings(env);
  const today = shopToday(env, settings);
  const drops = readDrops(env, 'storefront.get');
  const locked = lockedGoodIds(drops, today);
  const sellable = new Map(
    readGoods(env, 'storefront.get')
      .rows.filter((good) => good.status === 'Active' && good.sellable)
      .map((good) => [good.goodId, good]),
  );
  const tags = listTags(env).tags.filter((tag) => tag.active);
  const extras: GoodExtras = { ingredients: ingredientNames(env), activeTags: new Set(tags.map((tag) => tag.tagId)) };
  const goods = [...sellable.values()].filter((good) => !locked.has(good.goodId)).map((good) => publicGood(good, extras));
  const used = new Set(goods.flatMap((good) => good.tagIds));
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
      name: shopDisplayName(settings),
      tagline: settings.tagline ?? '',
      heroText: settings.hero_text ?? '',
      showLeadTime: notOff(settings.hero_show_lead_time),
      showHandoff: notOff(settings.hero_show_handoff),
      location: yes(settings.hero_show_location) ? (settings.hero_location ?? '').trim() : '',
      ctaOn: notOff(settings.cta_on),
      ctaTitle: settings.cta_title ?? '',
      ctaText: settings.cta_text ?? '',
      ctaButton: settings.cta_button ?? '',
      reviewsOn: notOff(settings.reviews_on),
      announcement,
      paused: yes(settings.paused),
      currency: settings.currency || 'USD',
      logoUrl: photoUrl(settings.logo_file_id),
      coverUrl: photoUrl(settings.cover_file_id),
      aboutText: settings.about_text ?? '',
      aboutImageUrl: photoUrl(settings.about_image_file_id),
      policiesText: settings.policies_text ?? '',
      // Kept off the public storefront so the baker's email and phone aren't exposed (D-130).
      contactEmail: '',
      contactPhone: '',
      socialLinks: socialLinks(settings.social_links_json),
    },
    theme: shopTheme(env, settings),
    categories: listCategories(env)
      .categories.filter((category) => category.active)
      .map(({ categoryId, name, description }) => ({ categoryId, name, description })),
    goods,
    tags: tags.filter((tag) => used.has(tag.tagId)).map(({ tagId, name }) => ({ tagId, name })),
    faq: listFaq(env)
      .faq.filter((item) => item.active && item.question.trim() !== '')
      .map(({ faqId, question, answer }) => ({ faqId, question, answer })),
    gallery: storefrontGallery(env),
    reviews: notOff(settings.reviews_on) ? storefrontReviews(env) : [],
    ordering: ordering(env, settings),
    drops: publicDrops(env, drops, sellable, today, extras),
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
