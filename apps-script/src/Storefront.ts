/** The public storefront (plan Section 10.1, P5-T01): everything customers see, kept in the script cache for a minute. */
import { deliveryFull, readDeliveryNotes } from '../../src/logic/delivery';
import { bookedDeliveries, isDeliveryFull, offerFor } from './Delivery';
import { z } from 'zod';
import {
  canFarmstand,
  isFarmstandOpen,
  noticeIconFor,
  NOTICE_REASONS,
  parseFarmstandItems,
  type NoticeReason,
} from '../../src/logic/farmstand';
import { photoUrlFor as photoUrl } from '../../src/logic/drive';
import { shopHeader } from '../../src/logic/headerLogo';
import { heroIconsOf } from '../../src/logic/heroIcons';
import { stockLeft } from '../../src/logic/availability';
import { paymentPolicyDays } from '../../src/logic/paymentDeadline';
import type { Drop } from '../../src/logic/dropContracts';
import { boxAllergens, boxContentsOf, boxIngredientNames, startsLater } from '../../src/logic/boxes';
import { dropGood, dropState, lockedGoodIds, showingDrop, testDrop, type ShowingDrop } from '../../src/logic/drops';
import type { Order } from '../../src/logic/model';
import { offeredAddOns } from '../../src/logic/addOns';
import { photosOf, photoUrlSchema } from '../../src/logic/goodPhotos';
import { boolCell } from '../../src/logic/sheetCells';
import {
  heroLogoShapeOf,
  PAST_DROPS_MAX,
  socialLinkSchema,
  storefrontDataSchema,
  type BoxItem,
  type PastDrop,
  type Ordering,
  type PublicAddOn,
  type PublicDrop,
  type PublicFarmstand,
  type PublicGood,
  type StorefrontSections,
  type StorefrontData,
} from '../../src/logic/storefrontContracts';
import type { BoxLine, GoodRecord, Ingredient } from '../../src/logic/goodsContracts';
import type { ShopEnv } from './Env';
import { readBoxContents, readGoods, readIngredients } from './Goods';
import { droppedQty, dropTheme, readDrops, testDropIds } from './Drops';
import { bookedOrders, readQuestions } from './OrderEditor';
import { readRules, shopToday } from './Schedule';
import { readSettings, shopDisplayName, shopTheme, STOREFRONT_CACHE_KEY } from './Settings';
import { listCategories, listFaq, listTags } from './SetupData';
import { storefrontGallery } from './Gallery';
import { storefrontReviews } from './Reviews';
import { storefrontBlog } from './Blog';
import { testModeFor } from './TestMode';

/** The owner chose one minute, so edits typed straight into the Sheet show up soon (P5-T01). */
export const STOREFRONT_CACHE_SECONDS = 60;
/** CacheService refuses values over 100 KB. */
const MAX_CACHED_CHARS = 90_000;

const yes = (text: string | undefined) => boolCell.safeParse(text ?? '').data ?? false;
/** On unless the baker turned it off; rows missing from older Sheets count as on. */
const notOff = (text: string | undefined) => (text ?? '').trim() === '' || (boolCell.safeParse(text).data ?? true);
const httpsOnly = (url: string) => (/^https:\/\/\S+$/.test(url.trim()) ? url.trim() : '');
const publicImageUrls = (good: GoodRecord) => photosOf(good).flatMap((photo) => {
  const parsed = photoUrlSchema.safeParse(photo.url);
  return parsed.success ? [parsed.data] : [];
});

function socialLinks(text: string | undefined) {
  try {
    const parsed = z.array(socialLinkSchema).safeParse(JSON.parse(text || '[]'));
    return parsed.success ? parsed.data.filter((link) => httpsOnly(link.url) !== '') : [];
  } catch {
    return [];
  }
}

/** What a box shows customers instead of a recipe: its goods, and their ingredients and allergens together (BOX-01). */
interface BoxView {
  contents: BoxItem[];
  ingredients: string[];
  allergens: string;
}

/** What a good shares beyond its own row: its ingredient names, the tags that are turned on (BK-08) and box contents. */
interface GoodExtras {
  ingredients: ReadonlyMap<string, string[]>;
  activeTags: ReadonlySet<string>;
  boxes: ReadonlyMap<string, BoxView>;
  lines: readonly BoxLine[];
  /** Every good in the Sheet, to find the add-ons each good offers (ADDON-01). */
  rows: readonly GoodRecord[];
}

/** The add-ons customers can tick on a good (ADDON-01): Active ones, in the baker's order, with their stock. */
function publicAddOns(good: GoodRecord, extras: GoodExtras): PublicAddOn[] {
  return offeredAddOns(good, extras.rows).map((addOn) => ({
    addOnId: addOn.goodId,
    name: addOn.name,
    description: addOn.description,
    price: addOn.price ?? 0,
    imageUrl: httpsOnly(addOn.imageUrl),
    imageUrls: publicImageUrls(addOn),
    tagIds: addOn.tagIds.filter((tagId) => extras.activeTags.has(tagId)),
    stockLeft: addOn.stockMode === 'total' ? Math.max(0, addOn.stock ?? 0) : null,
    dailyStock: addOn.stockMode === 'per_date' ? Math.max(0, addOn.stock ?? 0) : null,
    included: addOn.alwaysIncluded === true,
  }));
}

/**
 * Each box's contents with what customers see when they open one from the box (BOX-03), whatever the good's own
 * status: the box decides. Ingredient names only when the good has Show ingredients on; never amounts or stock.
 */
function boxViews(
  rows: readonly GoodRecord[],
  lines: readonly BoxLine[],
  recipes: readonly Ingredient[],
  names: ReadonlyMap<string, string[]>,
  activeTags: ReadonlySet<string>,
): Map<string, BoxView> {
  const views = new Map<string, BoxView>();
  for (const box of rows.filter((good) => good.kind === 'box')) {
    const contents = boxContentsOf(box.goodId, lines).flatMap((line): BoxItem[] => {
      const good = rows.find((row) => row.goodId === line.goodId);
      if (!good) return [];
      return [
        {
          goodId: good.goodId,
          name: good.name,
          qty: line.qty,
          imageUrl: httpsOnly(good.imageUrl),
          imageUrls: publicImageUrls(good),
          description: good.description,
          tagIds: good.tagIds.filter((tagId) => activeTags.has(tagId)),
          allergens: good.allergens,
          ingredients: good.showIngredients ? (names.get(good.goodId) ?? []) : [],
        },
      ];
    });
    views.set(box.goodId, { contents, ingredients: boxIngredientNames(box.goodId, lines, recipes), allergens: boxAllergens(box, lines, rows) });
  }
  return views;
}

/** Each good's ingredient names in recipe order, without amounts, notes or repeats. */
function ingredientNames(recipes: readonly Ingredient[]): Map<string, string[]> {
  const names = new Map<string, string[]>();
  for (const line of recipes) {
    const list = names.get(line.goodId) ?? [];
    if (!list.includes(line.ingredient)) list.push(line.ingredient);
    names.set(line.goodId, list);
  }
  return names;
}

function publicGood(good: GoodRecord, extras: GoodExtras): PublicGood {
  const box = extras.boxes.get(good.goodId);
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
    ...(good.options === undefined ? {} : { options: good.options }),
    availableDates: good.availableDates,
    availableWeekdays: good.availableWeekdays,
    stockMode: good.stockMode,
    description: good.description,
    allergens: box ? box.allergens : good.allergens,
    imageUrl: httpsOnly(good.imageUrl),
    imageUrls: publicImageUrls(good),
    featured: good.featured,
    allowInspirationPhotos: good.allowInspirationPhotos,
    allowCustomerNotes: good.allowCustomerNotes === true,
    ...(good.handToCustomer === true ? { handToCustomer: true } : {}),
    stockLeft: good.stockMode === 'total' ? Math.max(0, good.stock ?? 0) : null,
    dailyStock: good.stockMode === 'per_date' ? Math.max(0, good.stock ?? 0) : null,
    tagIds: good.tagIds.filter((tagId) => extras.activeTags.has(tagId)),
    ingredients: good.showIngredients ? (box ? box.ingredients : (extras.ingredients.get(good.goodId) ?? [])) : [],
    boxContents: box?.contents ?? [],
    comingSoon: false,
    inBoxes: [],
    addOns: publicAddOns(good, extras),
  };
}

/**
 * Adds what boxes need (BOX-02): whether each good is Coming soon and the boxes on the page it comes in. A box's
 * goods show only inside the box (BOX-03), so goods that aren't sold here get no card of their own.
 */
function withBoxes(sold: readonly PublicGood[], extras: GoodExtras, isSoon: (good: PublicGood) => boolean): PublicGood[] {
  const shown = sold.map((good) => ({ ...good, comingSoon: isSoon(good) }));
  const boxes = shown.filter((good) => extras.boxes.has(good.goodId));
  const holders = (goodId: string) => boxes.filter((box) => extras.lines.some((line) => line.boxId === box.goodId && line.goodId === goodId));
  return shown.map((good) => ({ ...good, inBoxes: holders(good.goodId).map((box) => box.name) }));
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
    if (!good || good.kind === 'addon') return [];
    const caps = [stockLeft(good, drop.pickupDate, booked), item.qty === null ? null : item.qty - (ordered[good.goodId] ?? 0)];
    const left = caps.filter((cap): cap is number => cap !== null);
    const sold = publicGood({ ...good, ...dropGood(good, item) }, extras);
    return [{ ...sold, stockMode: left.length > 0 ? 'total' : 'none', stockLeft: left.length > 0 ? Math.max(0, Math.min(...left)) : null, dailyStock: null }];
  });
}

/** In test mode the test drop shows, open, in place of the real one (TEST-01). */
function dropToShow(drops: readonly Drop[], today: string, test: boolean): ShowingDrop | null {
  const trying = test ? testDrop(drops, today) : null;
  return trying ? { drop: trying, state: 'open' } : showingDrop(drops, today);
}

/**
 * The one drop the storefront is about (DR-01): the open drop, else the next to open, else none. The drop decides what
 * shows (BOX-03): `goods` holds every good that isn't Archived, whatever its status or For sale.
 */
function publicDrops(
  env: ShopEnv,
  drops: readonly Drop[],
  goods: ReadonlyMap<string, GoodRecord>,
  today: string,
  extras: GoodExtras,
  settings: Record<string, string>,
  test: boolean,
): PublicDrop[] {
  const showing = dropToShow(drops, today, test);
  if (!showing) return [];
  const { drop, state } = showing;
  const ordered = droppedQty(env, testDropIds(drops)).get(drop.dropId) ?? {};
  const selling = dropGoods(drop, goods, bookedOrders(env, ''), ordered, extras);
  const offer = offerFor(settings, drop);
  const delivery = offer.offered
    ? { fee: offer.fee, full: isDeliveryFull(offer, bookedDeliveries(env, testDropIds(drops)), drop.dropId, ''), from: drop.deliveryFrom ?? '', until: drop.deliveryUntil ?? '' }
    : null;
  return [{ ...dropDetails(env, drop, selling, extras, settings, () => state === 'upcoming'), ...(delivery ? { delivery } : {}), state }];
}

/** What the drop page shows about a drop, on sale or ended. */
function dropDetails(
  env: ShopEnv,
  drop: Drop,
  selling: readonly PublicGood[],
  extras: GoodExtras,
  settings: Record<string, string>,
  isSoon: (good: PublicGood) => boolean,
): Omit<PublicDrop, 'state'> {
  const onSale = new Set(selling.map((good) => good.goodId));
  return {
    dropId: drop.dropId,
    name: drop.name,
    message: drop.message,
    opensOn: drop.opensOn,
    closesOn: drop.closesOn,
    pickupDate: drop.pickupDate,
    pickupFrom: drop.pickupFrom ?? '',
    pickupUntil: drop.pickupUntil ?? '',
    goods: withBoxes(selling, extras, isSoon),
    photoUrl: drop.photoUrl,
    featured: drop.goods.filter((item) => item.featured && onSale.has(item.goodId)).map((item) => item.goodId),
    theme: dropTheme(env, drop, settings),
    heroIcons: drop.heroIcons,
    hideFarmstand: drop.hideFarmstand === true,
    slug: drop.slug ?? '',
  };
}

/** Real drops that have ended, newest pickup first, with the goods they sold (SITE-02). Test drops never show. */
export function pastDrops(
  env: ShopEnv,
  drops: readonly Drop[],
  goods: ReadonlyMap<string, GoodRecord>,
  today: string,
  extras: GoodExtras,
  settings: Record<string, string>,
): PastDrop[] {
  return drops
    .filter((drop) => drop.test !== true && dropState(drop, today) === 'closed')
    .slice(0, PAST_DROPS_MAX)
    .map((drop) => ({ ...dropDetails(env, drop, dropGoods(drop, goods, [], {}, extras), extras, settings, () => false), state: 'closed' as const, slug: drop.slug ?? '' }));
}

/** A closed notice still running at `now` (FS-NOTICE-01); null when there is none. */
function farmstandNotice(settings: Record<string, string>, now: Date): PublicFarmstand['notice'] {
  const until = (settings.farmstand_notice_until ?? '').trim();
  const reason = (settings.farmstand_notice_reason ?? '').trim();
  if (!isFarmstandOpen(until, now) || !(NOTICE_REASONS as readonly string[]).includes(reason)) return null;
  const known = reason as NoticeReason;
  return {
    reason: known,
    icon: noticeIconFor(known, (settings.farmstand_notice_icon ?? '').trim()),
    message: (settings.farmstand_notice_message ?? '').trim(),
    until,
  };
}

/**
 * The farmstand (FS-01): the baker's goods in their order, skipping any that are no longer Active with a set price.
 * Null when the section is off or nothing is left to show. Bought in person only, so nothing here is orderable.
 */
function publicFarmstand(
  settings: Record<string, string>,
  rows: readonly GoodRecord[],
  extras: GoodExtras,
  now: Date,
): PublicFarmstand | null {
  if (!notOff(settings.section_farmstand_on)) return null;
  const usable = new Map(rows.filter(canFarmstand).map((good) => [good.goodId, good]));
  const items = parseFarmstandItems(settings.farmstand_goods_json).flatMap((item) => {
    const good = usable.get(item.goodId);
    // Bought in person, so no add-ons to choose (ADDON-01).
    return good ? [{ good: { ...publicGood(good, extras), addOns: [] }, status: item.status, qty: item.qty }] : [];
  });
  if (items.length === 0) return null;
  return {
    openUntil: (settings.farmstand_open_until ?? '').trim(),
    notice: farmstandNotice(settings, now),
    location: (settings.farmstand_location ?? '').trim(),
    photoUrl: photoUrl(settings.farmstand_photo_file_id),
    items,
  };
}

/** Which storefront sections the baker shows (VIS-01); blank or missing rows count as on. */
const storefrontSections = (settings: Record<string, string>): StorefrontSections => ({
  upcomingDrop: notOff(settings.section_upcoming_drop_on),
  featured: notOff(settings.section_featured_on),
  menu: notOff(settings.section_menu_on),
  about: notOff(settings.section_about_on),
  gallery: notOff(settings.section_gallery_on),
  policies: notOff(settings.section_policies_on),
  faq: notOff(settings.section_faq_on),
});

/** What the request form needs to offer only open days. Counts only, never who ordered. */
function ordering(env: ShopEnv, settings: Record<string, string>, test: boolean): Ordering {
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
  const offer = offerFor(settings, null);
  return {
    today,
    // Test mode takes requests even while the shop is paused or requests are off (TEST-01).
    rules: test ? { ...readRules(env, settings), paused: false } : readRules(env, settings),
    booked: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, day]) => ({ date, ...day })),
    questions: readQuestions(env).rows,
    // Always blank: the address is the baker's home and goes only to paid pickup customers (DELIVERY-01). Older apps need the field.
    pickupAddress: '',
    deliveryOn: offer.offered,
    deliveryFee: offer.fee,
    deliveryFullDates: offer.offered && offer.limit !== null ? [...bookedDeliveries(env, new Set()).days].filter(([date, count]) => date >= today && deliveryFull(offer.limit, count)).map(([date]) => date).sort() : [],
    deliveryNotes: readDeliveryNotes(settings.delivery_notes_json),
    requestsOn: test || yes(settings.storefront_requests),
    paymentPolicyDays: paymentPolicyDays(settings.payment_policy_days),
    termsText: settings.terms_text ?? '',
    termsRequired: yes(settings.terms_required),
  };
}

function buildStorefront(env: ShopEnv, test: boolean): StorefrontData {
  const settings = readSettings(env);
  const today = shopToday(env, settings);
  const drops = readDrops(env, 'storefront.get');
  const locked = lockedGoodIds(drops, today);
  const rows = readGoods(env, 'storefront.get').rows;
  const sellable = new Map(rows.filter((good) => good.status === 'Active' && good.sellable).map((good) => [good.goodId, good]));
  const tags = listTags(env).tags.filter((tag) => tag.active);
  const recipes = readIngredients(env, 'storefront.get');
  const lines = readBoxContents(env, 'storefront.get');
  const names = ingredientNames(recipes);
  const activeTags = new Set(tags.map((tag) => tag.tagId));
  const extras: GoodExtras = { ingredients: names, activeTags, boxes: boxViews(rows, lines, recipes, names, activeTags), lines, rows };
  const sold = [...sellable.values()].filter((good) => !locked.has(good.goodId)).map((good) => publicGood(good, extras));
  const goods = withBoxes(sold, extras, (good) => startsLater(good, today));
  const inDrops = new Map(rows.filter((good) => good.status !== 'Archived').map((good) => [good.goodId, good]));
  const shownDrops = publicDrops(env, drops, inDrops, today, extras, settings, test);
  const farmstand = publicFarmstand(settings, rows, extras, env.now());
  const ended = notOff(settings.ended_drop_pages_on) ? pastDrops(env, drops, inDrops, today, extras, settings) : [];
  const used = new Set(
    [...goods, ...[...shownDrops, ...ended].flatMap((drop) => drop.goods), ...(farmstand?.items.map((item) => item.good) ?? [])].flatMap((good) => [
      ...good.tagIds,
      ...good.boxContents.flatMap((item) => item.tagIds),
      ...good.addOns.flatMap((addOn) => addOn.tagIds),
    ]),
  );
  return {
    shop: {
      name: shopDisplayName(settings),
      tagline: settings.tagline ?? '',
      heroText: settings.hero_text ?? '',
      heroEyebrow: settings.hero_eyebrow ?? '',
      heroIcons: heroIconsOf(settings.hero_icons),
      showLeadTime: notOff(settings.hero_show_lead_time),
      showHandoff: notOff(settings.hero_show_handoff),
      location: yes(settings.hero_show_location) ? (settings.hero_location ?? '').trim() : '',
      heroLogoShape: yes(settings.hero_logo_on) ? heroLogoShapeOf(settings.hero_logo_shape) : null,
      ctaOn: notOff(settings.cta_on),
      ctaTitle: settings.cta_title ?? '',
      ctaText: settings.cta_text ?? '',
      ctaButton: settings.cta_button ?? '',
      reviewsOn: notOff(settings.reviews_on),
      // The News banner is retired (BANNER-02, D-157): old announcement_* rows stay in the Sheet, unused.
      announcement: '',
      sections: storefrontSections(settings),
      paused: !test && yes(settings.paused),
      currency: settings.currency || 'USD',
      logoUrl: photoUrl(settings.logo_file_id),
      ...shopHeader(settings),
      coverUrl: photoUrl(settings.cover_file_id),
      landingTitle: (settings.landing_title ?? '').trim(),
      landingText: (settings.landing_text ?? '').trim(),
      landingPhotoUrl: photoUrl(settings.landing_photo_file_id),
      aboutText: settings.about_text ?? '',
      aboutImageUrl: photoUrl(settings.about_image_file_id),
      policiesText: settings.policies_text ?? '',
      // Kept off the public storefront so the baker's email and phone aren't exposed (D-130).
      contactEmail: '',
      contactPhone: '',
      socialLinks: socialLinks(settings.social_links_json),
      businessDetails: (settings.business_details ?? '').trim(),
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
    ordering: ordering(env, settings, test),
    drops: shownDrops,
    farmstand,
    pastDrops: ended,
    ...storefrontBlog(env),
    testMode: test,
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

/**
 * The storefront. With the shop's test link code (TEST-01) it's built fresh in test mode and never cached or
 * published; a wrong code gets the normal storefront, whose `testMode` false tells the page the link no longer works.
 */
export function getStorefront(env: ShopEnv, testCode?: string): StorefrontData {
  if (testCode !== undefined && testCode !== '' && testModeFor(env, testCode)) return buildStorefront(env, true);
  const hit = cachedStorefront(env);
  if (hit) return hit;
  const data = buildStorefront(env, false);
  const text = JSON.stringify(data);
  if (text.length <= MAX_CACHED_CHARS) env.cache.put(STOREFRONT_CACHE_KEY, text, STOREFRONT_CACHE_SECONDS);
  return data;
}
