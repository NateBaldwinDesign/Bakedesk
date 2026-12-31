/** The Goods tab: reading goods for every screen, plus `goods.list` and `goods.save` (plan Sections 6 and 7, P3-T01). */
import { z } from 'zod';
import {
  goodRecordSchema,
  goodsReorderPayload,
  goodsSavePayload,
  goodsSetFeaturedPayload,
  goodsBulkUpdatePayload,
  type GoodsBulkChanges,
  type GoodsBulkUpdateData,
  type GoodRecord,
  type BoxLine,
  type GoodsData,
  type Ingredient,
  type GoodsSaveData,
} from '../../src/logic/goodsContracts';
import { boolCell, centsToDollars, dateCell, decimalCell, intCell, moneyCell, textCell } from '../../src/logic/sheetCells';
import { ShopError, type ShopEnv } from './Env';
import { clearStorefrontCache, readSettings } from './Settings';
import { readDrops } from './Drops';
import { shopToday } from './Schedule';
import { holdingDrop } from '../../src/logic/drops';
import { listCategories, listTags } from './SetupData';
import { isMadeId } from '../../src/logic/newIds';
import { addSelfAddedColumns, appendRow, logSkipped, newId, parsePayload, readTable, updateRow, type TableRead } from './Table';
import { renameFolder } from './DriveFolders';
import { applyBulkChanges, dropHoldReason } from '../../src/logic/goodsBulk';
import { goodPhotoCellSchema } from '../../src/logic/goodPhotos';
import { goodOptionsCellSchema } from '../../src/logic/goodOptions';
import { recipeMinutesSchema } from '../../src/logic/postRecipe';

/** Method or notes text, without the apostrophe that blocks formulas (FB-11). Blank on Sheets without the column. */
const recipeTextCell = z
  .string()
  .optional()
  .transform((text) => (text ?? '').trim().replace(/^'(?=[=+\-@])/, ''));

/** A prep or bake time in whole minutes; blank, mistyped or missing reads as none (RECIPE-LINK-01). */
const minutesCell = z
  .string()
  .optional()
  .transform((text) => {
    const cell = (text ?? '').trim();
    return cell === '' ? null : (recipeMinutesSchema.safeParse(Number(cell)).data ?? null);
  });

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const listOf = (text: string) => text.split(/[,|]/).map((part) => part.trim()).filter((part) => part !== '');
/** Blank means no for the optional yes/no columns. */
const optionalBool = (text: string) => (text.trim() === '' ? false : boolCell.safeParse(text).data);

/** A Goods row typed by hand: blank status means Active, blank sellable means yes, blank price type follows the price. */
const goodRow = z
  .object({
    good_id: textCell,
    name: textCell,
    description: textCell,
    category_id: textCell,
    image_url: textCell,
    image_file_id: textCell,
    images_json: textCell.pipe(goodPhotoCellSchema),
    allergens: textCell,
    internal_notes: textCell,
    status: textCell,
    sellable: textCell,
    price_type: textCell,
    price: moneyCell,
    unit_label: textCell,
    pieces_per_unit: intCell,
    min_qty: intCell,
    max_qty: intCell,
    qty_step: intCell,
    options_json: textCell.pipe(goodOptionsCellSchema),
    allow_inspiration_photos: textCell,
    allow_customer_notes: textCell,
    hand_to_customer: textCell.default(''),
    featured: textCell,
    available_dates: textCell,
    available_weekdays: textCell,
    stock_mode: textCell,
    stock: intCell,
    instant_invoice: textCell,
    sort: intCell,
    recipe_doc_id: textCell,
    recipe_url: textCell,
    recipe_method: recipeTextCell,
    recipe_notes: recipeTextCell,
    yield_qty: decimalCell,
    yield_unit: textCell,
    prep_minutes: minutesCell,
    bake_minutes: minutesCell,
    tag_ids: textCell,
    show_ingredients: textCell,
    kind: textCell,
    addon_ids: textCell,
    addon_included: textCell,
  })
  .transform((row, ctx): GoodRecord => {
    const bad = (column: string, message: string) => ctx.addIssue({ code: 'custom', path: [column], message });
    const status = ['Active', 'Hidden', 'Archived'].find((word) => word.toLowerCase() === (row.status || 'active').toLowerCase());
    if (!status) bad('status', 'should be Active, Hidden or Archived');
    const sellable = row.sellable === '' ? true : boolCell.safeParse(row.sellable).data;
    if (sellable === undefined) bad('sellable', 'should be TRUE or FALSE');
    const priceType = (row.price_type || (row.price === null ? 'variable' : 'fixed')).toLowerCase();
    if (!['fixed', 'variable', 'none'].includes(priceType)) bad('price_type', 'should be fixed, variable or none');
    const dates = listOf(row.available_dates).map((text) => dateCell.safeParse(text).data ?? null);
    if (dates.includes(null)) bad('available_dates', 'should be dates like 2026-12-24, separated by commas');
    const weekdays = listOf(row.available_weekdays).map((text) => {
      const word = text.toLowerCase();
      return /^[0-6]$/.test(word) ? Number(word) : WEEKDAYS.findIndex((day) => day.toLowerCase() === word.slice(0, 3));
    });
    if (weekdays.some((day) => day < 0)) bad('available_weekdays', 'should be days like Mon, Fri or 0 to 6');
    const stockMode = (row.stock_mode || 'none').toLowerCase();
    if (!['none', 'total', 'per_date'].includes(stockMode)) bad('stock_mode', 'should be none, total or per_date');
    const kind = (row.kind || 'good').toLowerCase();
    if (kind !== 'good' && kind !== 'box' && kind !== 'addon') bad('kind', 'should be good, box or addon');
    // An add-on is never sold or featured on its own, whatever the Sheet says (ADDON-01).
    const addOn = kind === 'addon';
    const flags = {
      instant_invoice: optionalBool(row.instant_invoice),
      allow_inspiration_photos: optionalBool(row.allow_inspiration_photos),
      allow_customer_notes: optionalBool(row.allow_customer_notes),
      hand_to_customer: optionalBool(row.hand_to_customer),
      featured: optionalBool(row.featured),
      show_ingredients: optionalBool(row.show_ingredients),
      addon_included: optionalBool(row.addon_included),
    };
    for (const [column, value] of Object.entries(flags)) if (value === undefined) bad(column, 'should be TRUE or FALSE');
    return {
      goodId: row.good_id,
      kind: kind === 'box' || kind === 'addon' ? kind : 'good',
      name: row.name,
      description: row.description,
      categoryId: row.category_id,
      allergens: row.allergens,
      internalNotes: row.internal_notes,
      imageUrl: row.images_json === undefined ? row.image_url : row.images_json[0]?.url ?? '',
      imageFileId: row.images_json === undefined ? row.image_file_id : row.images_json[0]?.fileId ?? '',
      images: row.images_json,
      status: (status ?? 'Active') as GoodRecord['status'],
      sellable: addOn ? false : (sellable ?? false),
      priceType: priceType as GoodRecord['priceType'],
      price: row.price,
      unitLabel: row.unit_label,
      piecesPerUnit: row.pieces_per_unit,
      minQty: row.min_qty,
      maxQty: row.max_qty,
      qtyStep: row.qty_step,
      ...(kind === 'good' && row.options_json !== undefined ? { options: row.options_json } : {}),
      availableDates: dates.filter((date): date is string => date !== null),
      availableWeekdays: weekdays,
      stockMode: stockMode as GoodRecord['stockMode'],
      stock: row.stock,
      instantInvoice: flags.instant_invoice ?? false,
      allowInspirationPhotos: flags.allow_inspiration_photos ?? false,
      allowCustomerNotes: !addOn && (flags.allow_customer_notes ?? false),
      handToCustomer: !addOn && (flags.hand_to_customer ?? false),
      featured: addOn ? false : (flags.featured ?? false),
      sort: row.sort ?? 0,
      recipeDocId: row.recipe_doc_id,
      recipeUrl: row.recipe_url,
      recipeMethod: row.recipe_method,
      recipeNotes: row.recipe_notes,
      yieldQty: row.yield_qty,
      yieldUnit: row.yield_unit,
      prepMinutes: row.prep_minutes,
      bakeMinutes: row.bake_minutes,
      tagIds: [...new Set(listOf(row.tag_ids))],
      showIngredients: flags.show_ingredients ?? false,
      addOnIds: addOn ? [] : [...new Set(listOf(row.addon_ids))],
      // A free gift is always $0, whatever the price cell says (ADDON-02).
      ...(addOn && flags.addon_included ? { alwaysIncluded: true, priceType: 'fixed' as const, price: 0 } : {}),
    };
  })
  .pipe(goodRecordSchema);

/** Every good with an ID, in storefront order. Rows BakeDesk can't read are skipped and noted in the Log tab. */
export function readGoods(env: ShopEnv, action: string): TableRead<GoodRecord> {
  const read = readTable(env, 'Goods', goodRow);
  logSkipped(env, action, read);
  const rows = read.rows
    .filter((good) => good.goodId !== '')
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return { rows, skipped: read.skipped };
}

const ingredientRow = z
  .object({ good_id: textCell, line_no: intCell, ingredient: textCell, qty: decimalCell, unit: textCell, note: textCell })
  .transform(
    (row): Ingredient => ({
      goodId: row.good_id,
      lineNo: row.line_no ?? 0,
      ingredient: row.ingredient,
      qty: row.qty,
      unit: row.unit,
      note: row.note,
    }),
  );

/** Every ingredient line, in line order. Rows BakeDesk can't read are skipped and noted in the Log tab. */
export function readIngredients(env: ShopEnv, action: string): Ingredient[] {
  const read = readTable(env, 'RecipeIngredients', ingredientRow);
  logSkipped(env, action, read);
  return read.rows.filter((line) => line.goodId !== '' && line.ingredient !== '').sort((a, b) => a.lineNo - b.lineNo);
}

const boxLineRow = z
  .object({ box_id: textCell, line_no: intCell, good_id: textCell, qty: intCell })
  .refine((row) => row.qty === null || row.qty >= 1, { path: ['qty'], message: 'should be 1 or more' })
  .transform((row): BoxLine => ({ boxId: row.box_id, lineNo: row.line_no ?? 0, goodId: row.good_id, qty: row.qty ?? 1 }));

/** What is in every box, in line order (BOX-01). Rows BakeDesk can't read are skipped and noted in the Log tab. */
export function readBoxContents(env: ShopEnv, action: string): BoxLine[] {
  const read = readTable(env, 'BoxContents', boxLineRow);
  logSkipped(env, action, read);
  return read.rows.filter((line) => line.boxId !== '' && line.goodId !== '').sort((a, b) => a.lineNo - b.lineNo);
}

export function goodsData(env: ShopEnv, action: string): GoodsData {
  return {
    photoGallery: true,
    goods: readGoods(env, action).rows,
    ingredients: readIngredients(env, action),
    boxContents: readBoxContents(env, action),
    categories: listCategories(env).categories.map(({ categoryId, name }) => ({ categoryId, name })),
    tags: listTags(env).tags.filter((tag) => tag.active).map(({ tagId, name }) => ({ tagId, name })),
  };
}

export const listGoods = (env: ShopEnv): GoodsData => goodsData(env, 'goods.list');

type GoodInput = z.infer<typeof goodsSavePayload>['good'];

/** The script's own checks; the app shows the same messages but is never trusted (AGENTS.md). */
function checkGood(good: GoodInput, others: { name: string }[], categoryIds: string[]): void {
  const refuse = (message: string) => {
    throw new ShopError('BAD_REQUEST', message);
  };
  const sameName = others.find((other) => other.name.trim().toLowerCase() === good.name.toLowerCase());
  if (sameName) refuse(`There is already a good called ${sameName.name}.`);
  if (good.categoryId !== '' && !categoryIds.includes(good.categoryId)) {
    refuse('That category is no longer in the Sheet. Refresh and try again.');
  }
  if (good.priceType === 'fixed' && good.price === null) refuse('Add a price, or choose "Price set per order".');
  if (good.minQty !== null && good.maxQty !== null && good.minQty > good.maxQty) {
    refuse('The smallest order can’t be more than the largest order.');
  }
  if (good.stockMode !== 'none' && good.stock === null) refuse('Add how many you can make, or turn off the stock limit.');
  const badDate = good.availableDates.find((date) => !dateCell.safeParse(date).success);
  if (badDate) refuse(`${badDate} is not a real date.`);
}

const unique = <T>(items: readonly T[]) => [...new Set(items)];
const datesCell = (dates: readonly string[]) => unique(dates).sort().join(', ');
const weekdaysCell = (days: readonly number[]) =>
  unique(days)
    .sort()
    .map((day) => WEEKDAYS[day])
    .join(', ');

/**
 * An add-on keeps only its name, description, tags, status, fixed price and stock; it is never for sale on its own,
 * featured, dated or limited per order (ADDON-01).
 */
function asAddOn(good: GoodInput): GoodInput {
  return {
    ...good,
    categoryId: '',
    allergens: '',
    sellable: false,
    featured: false,
    priceType: 'fixed',
    unitLabel: '',
    piecesPerUnit: null,
    minQty: null,
    maxQty: null,
    qtyStep: null,
    availableDates: [],
    availableWeekdays: [],
    instantInvoice: false,
    allowInspirationPhotos: false,
    allowCustomerNotes: false,
    handToCustomer: false,
    showIngredients: false,
    addOnIds: undefined,
    ...(good.alwaysIncluded ? { alwaysIncluded: true, price: 0 } : { alwaysIncluded: false }),
  };
}

/** The add-ons a good may offer: add-ons still in the Sheet, in the chosen order. Others are dropped, like tags. */
function knownAddOnIds(ids: readonly string[], goods: readonly GoodRecord[]): string[] {
  const addOns = new Set(goods.filter((good) => good.kind === 'addon').map((good) => good.goodId));
  return [...new Set(ids)].filter((id) => addOns.has(id));
}

/** Only the columns the Goods editor changes; omitted options and catalog assets stay as they are. */
function goodCells(good: GoodInput, tagIds: string[]) {
  return {
    name: good.name,
    description: good.description,
    category_id: good.categoryId,
    allergens: good.allergens,
    internal_notes: good.internalNotes,
    sellable: good.sellable,
    status: good.status,
    price_type: good.priceType,
    price: good.priceType === 'fixed' && good.price !== null ? centsToDollars(good.price) : '',
    unit_label: good.unitLabel,
    pieces_per_unit: good.piecesPerUnit ?? '',
    min_qty: good.minQty ?? '',
    max_qty: good.maxQty ?? '',
    qty_step: good.qtyStep ?? '',
    ...(good.options === undefined ? {} : { options_json: JSON.stringify({ choices: good.options }) }),
    available_dates: datesCell(good.availableDates),
    available_weekdays: weekdaysCell(good.availableWeekdays),
    stock_mode: good.stockMode,
    stock: good.stockMode === 'none' ? '' : (good.stock ?? ''),
    instant_invoice: good.instantInvoice,
    allow_inspiration_photos: good.allowInspirationPhotos,
    allow_customer_notes: good.allowCustomerNotes,
    ...(good.handToCustomer === undefined ? {} : { hand_to_customer: good.handToCustomer }),
    tag_ids: tagIds.join(' | '),
    show_ingredients: good.showIngredients,
    ...(good.featured === undefined ? {} : { featured: good.featured }),
    ...(good.addOnIds === undefined ? {} : { addon_ids: good.addOnIds.join(' | ') }),
    ...(good.alwaysIncluded === undefined ? {} : { addon_included: good.alwaysIncluded }),
  };
}

const sameList = (a: readonly (string | number)[], b: readonly (string | number)[]) =>
  [...new Set(a)].sort().join() === [...new Set(b)].sort().join();

/** Status, For sale and Offer it on are the drop's to set until the drop is over (BOX-03, D-142). */
function dropFieldsChanged(before: GoodRecord, after: Pick<GoodRecord, 'status' | 'sellable' | 'availableDates' | 'availableWeekdays'>): boolean {
  return (
    before.status !== after.status ||
    before.sellable !== after.sellable ||
    !sameList(before.availableDates, after.availableDates) ||
    !sameList(before.availableWeekdays, after.availableWeekdays)
  );
}

/** The name of the drop holding each good, or null. Closed drops hold nothing. */
function dropHolds(env: ShopEnv, action: string): (goodId: string) => string | null {
  const drops = readDrops(env, action);
  const today = shopToday(env, readSettings(env));
  return (goodId) => holdingDrop(drops, goodId, today)?.name ?? null;
}

export function saveGood(payload: unknown, env: ShopEnv): GoodsSaveData {
  const goodId = env.withLock(() => saveGoodLocked(payload, env));
  clearStorefrontCache(env);
  return { ...goodsData(env, 'goods.save'), goodId };
}

/** Caller holds the script lock. Shared with the create-only recipe importer; no read-response side effects. */
export function saveGoodLocked(payload: unknown, env: ShopEnv): string {
  const { good: input } = parsePayload(goodsSavePayload, payload);
  const stamp = env.now().toISOString();
  let goodId: string = input.goodId ?? '';
  // Raw rows, so a good with a damaged cell still counts for names and sort order.
  const existing = env.tabs.readRows('Goods').map((row) => ({
    goodId: (row.good_id ?? '').trim(),
    name: row.name ?? '',
    sort: intCell.safeParse(row.sort ?? '').data ?? 0,
  }));
  // A new good the admin named itself (D-215); once it is in the Sheet, a resend just changes it.
  const adding = goodId !== '' && input.isNew === true && !existing.some((row) => row.goodId === goodId);
  if (adding && !isMadeId('good', goodId)) throw new ShopError('BAD_REQUEST', 'That new good’s ID isn’t valid.');
  if (goodId && !adding && !existing.some((row) => row.goodId === goodId)) {
    throw new ShopError('NOT_FOUND', 'That good is no longer in the Sheet. Refresh and try again.');
  }
  const others = existing.filter((row) => row.goodId !== goodId);
  const records = readGoods(env, 'goods.save').rows;
  const kind = goodId && !adding ? (records.find((row) => row.goodId === goodId)?.kind ?? input.kind) : input.kind;
  if (kind !== 'good' && input.options?.length) {
    throw new ShopError('BAD_REQUEST', 'Options are for goods, not boxes or add-ons.');
  }
  if (kind === 'addon' && input.addOnIds && input.addOnIds.length > 0) {
    throw new ShopError('BAD_REQUEST', 'An add-on can’t offer other add-ons.');
  }
  if (kind === 'addon' && !input.alwaysIncluded && (input.priceType !== 'fixed' || input.price === null)) {
    throw new ShopError('BAD_REQUEST', 'Add a price for this add-on. Use 0 if it’s free.');
  }
  const good =
    kind === 'addon'
      ? asAddOn(input)
      : { ...input, addOnIds: input.addOnIds && knownAddOnIds(input.addOnIds, records), alwaysIncluded: undefined };
  checkGood(good, others, listCategories(env).categories.map((category) => category.categoryId));
  // Tags removed from the Sheet by hand are dropped rather than refused, so the baker can always save (like D-058).
  const knownTags = new Set(listTags(env).tags.map((tag) => tag.tagId));
  const tagIds = [...new Set(good.tagIds)].filter((id) => knownTags.has(id));
  if (good.handToCustomer !== undefined) addSelfAddedColumns(env, 'Goods');
  const cells = { ...goodCells(good, tagIds), updated_at: stamp };
  if (goodId && !adding) {
    const record = records.find((row) => row.goodId === goodId);
    const dropName = dropHolds(env, 'goods.save')(goodId);
    if (record && dropName && dropFieldsChanged(record, good)) throw new ShopError('CONFLICT', dropHoldReason(dropName));
    const before = env.tabs.readRows('Goods').find((row) => (row.good_id ?? '').trim() === goodId);
    updateRow(env, 'Goods', 'good_id', goodId, cells);
    if (before && (before.name ?? '').trim() !== good.name.trim()) {
      renameFolder(env, (before.folder_id ?? '').trim(), good.name.trim(), 'goods.save');
    }
  } else {
    if (!adding) goodId = newId(env, 'good');
    const sort = existing.reduce((max, row) => Math.max(max, row.sort + 1), 1);
    appendRow(env, 'Goods', { ...cells, good_id: goodId, kind: good.kind, sort, created_at: stamp });
  }
  return goodId;
}

/** `goods.reorder`: rewrites `sort` so the storefront goods come first, in the baker's order (P3-T07). */
export function reorderGoods(payload: unknown, env: ShopEnv): GoodsData {
  const { goodIds } = parsePayload(goodsReorderPayload, payload);
  if (new Set(goodIds).size !== goodIds.length) throw new ShopError('BAD_REQUEST', 'A good appears twice in the new order.');
  env.withLock(() => {
    const goods = readGoods(env, 'goods.reorder').rows;
    const onSale = goods.filter((good) => good.sellable && good.status === 'Active').map((good) => good.goodId);
    if (onSale.length !== goodIds.length || !onSale.every((id) => goodIds.includes(id))) {
      throw new ShopError('CONFLICT', 'Your goods have changed since you opened this screen. Refresh and try again.');
    }
    const rest = goods.map((good) => good.goodId).filter((id) => !goodIds.includes(id));
    const stamp = env.now().toISOString();
    [...goodIds, ...rest].forEach((id, index) => {
      const good = goods.find((candidate) => candidate.goodId === id);
      if (good?.sort !== index + 1) updateRow(env, 'Goods', 'good_id', id, { sort: index + 1, updated_at: stamp });
    });
  });
  clearStorefrontCache(env);
  return goodsData(env, 'goods.reorder');
}

/** `goods.setFeatured`: the star on the Goods screen (P3-T07). */
export function setGoodFeatured(payload: unknown, env: ShopEnv): GoodsData {
  const { goodId, featured } = parsePayload(goodsSetFeaturedPayload, payload);
  env.withLock(() => {
    if (!env.tabs.readRows('Goods').some((row) => (row.good_id ?? '').trim() === goodId)) {
      throw new ShopError('NOT_FOUND', 'That good is no longer in the Sheet. Refresh and try again.');
    }
    if (featured && readGoods(env, 'goods.setFeatured').rows.some((good) => good.goodId === goodId && good.kind === 'addon')) {
      throw new ShopError('BAD_REQUEST', 'Add-ons can’t be featured. They only show on the goods that offer them.');
    }
    updateRow(env, 'Goods', 'good_id', goodId, { featured, updated_at: env.now().toISOString() });
  });
  clearStorefrontCache(env);
  return goodsData(env, 'goods.setFeatured');
}

/** The Sheet columns a bulk edit changes, taken from the merged good so they match what the app shows. */
function bulkCells(changes: GoodsBulkChanges, good: GoodRecord) {
  return {
    ...(changes.tags ? { tag_ids: good.tagIds.join(' | ') } : {}),
    ...(changes.categoryId !== undefined ? { category_id: good.categoryId } : {}),
    ...(changes.sellable !== undefined ? { sellable: good.sellable } : {}),
    ...(changes.featured !== undefined ? { featured: good.featured } : {}),
    ...(changes.status !== undefined ? { status: good.status } : {}),
    ...(changes.minQty !== undefined ? { min_qty: good.minQty ?? '' } : {}),
    ...(changes.maxQty !== undefined ? { max_qty: good.maxQty ?? '' } : {}),
    ...(changes.qtyStep !== undefined ? { qty_step: good.qtyStep ?? '' } : {}),
    ...(changes.stock ? { stock_mode: good.stockMode, stock: good.stock ?? '' } : {}),
    ...(changes.offerOn
      ? { available_dates: datesCell(good.availableDates), available_weekdays: weekdaysCell(good.availableWeekdays) }
      : {}),
    ...(changes.price
      ? {
          price_type: good.priceType,
          price: good.price === null ? '' : centsToDollars(good.price),
          ...(changes.price.unitLabel !== undefined ? { unit_label: good.unitLabel } : {}),
        }
      : {}),
    ...(changes.allergens !== undefined ? { allergens: good.allergens } : {}),
    ...(changes.allowInspirationPhotos !== undefined ? { allow_inspiration_photos: good.allowInspirationPhotos } : {}),
    ...(changes.showIngredients !== undefined ? { show_ingredients: good.showIngredients } : {}),
  };
}

/**
 * `goods.bulkUpdate` (GOODS-BULK-01): one set of changes for several goods. Only the chosen columns are written.
 * A good that can't take the change is skipped with the reason; the rest are still changed.
 */
export function bulkUpdateGoods(payload: unknown, env: ShopEnv): GoodsBulkUpdateData {
  const { goodIds, changes } = parsePayload(goodsBulkUpdatePayload, payload);
  const badDate = changes.offerOn?.when === 'dates' ? changes.offerOn.dates.find((date) => !dateCell.safeParse(date).success) : undefined;
  if (badDate) throw new ShopError('BAD_REQUEST', `${badDate} is not a real date.`);
  const changed: string[] = [];
  const skipped: GoodsBulkUpdateData['skipped'] = [];
  env.withLock(() => {
    if (changes.categoryId && !listCategories(env).categories.some((category) => category.categoryId === changes.categoryId)) {
      throw new ShopError('BAD_REQUEST', 'That category is no longer in the Sheet. Refresh and try again.');
    }
    // Tags removed from the Sheet by hand are dropped rather than refused, like goods.save.
    const knownTags = new Set(listTags(env).tags.map((tag) => tag.tagId));
    const known = (ids: string[]) => ids.filter((id) => knownTags.has(id));
    const tags: GoodsBulkChanges['tags'] =
      changes.tags?.mode === 'replace'
        ? { mode: 'replace', tagIds: known(changes.tags.tagIds) }
        : changes.tags && { ...changes.tags, add: known(changes.tags.add) };
    const cleaned = { ...changes, tags };
    const goods = readGoods(env, 'goods.bulkUpdate').rows;
    const rawNames = new Map(env.tabs.readRows('Goods').map((row) => [(row.good_id ?? '').trim(), (row.name ?? '').trim()]));
    const stamp = env.now().toISOString();
    const heldBy = dropHolds(env, 'goods.bulkUpdate');
    for (const goodId of unique(goodIds)) {
      const good = goods.find((candidate) => candidate.goodId === goodId);
      if (!good) {
        const name = rawNames.get(goodId);
        const reason =
          name === undefined ? 'This good is no longer in the Sheet.' : 'A cell in this good’s row can’t be read. Fix it in the Sheet.';
        skipped.push({ goodId, name: name ?? '', reason });
        continue;
      }
      if (good.kind === 'addon') {
        skipped.push({ goodId, name: good.name, reason: 'Add-ons can’t be changed in a bulk edit. Open the add-on instead.' });
        continue;
      }
      const result = applyBulkChanges(good, cleaned, heldBy(goodId));
      if (!result.ok) {
        skipped.push({ goodId, name: good.name, reason: result.reason });
        continue;
      }
      updateRow(env, 'Goods', 'good_id', goodId, { ...bulkCells(cleaned, result.good), updated_at: stamp });
      changed.push(goodId);
    }
  });
  if (changed.length > 0) clearStorefrontCache(env);
  return { ...goodsData(env, 'goods.bulkUpdate'), changed, skipped };
}
