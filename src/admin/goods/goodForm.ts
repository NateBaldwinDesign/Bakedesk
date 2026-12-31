/** The good editor's form values and how they map to and from `goods.save` (plan Section 7, P3-T01). */
import type { GoodKind, GoodRecord, GoodsSaveInput, GoodStatus } from '../../logic/goodsContracts';
import { goodOptionsSchema } from '../../logic/goodOptions';

type Amount = number | '';

export interface GoodFormValues {
  /** Fixed once the good is added (BOX-01). */
  kind: GoodKind;
  name: string;
  description: string;
  categoryId: string;
  /** Tags the editor doesn't list (turned off ones) are kept as they are. */
  tagIds: string[];
  allergens: string;
  internalNotes: string;
  sellable: boolean;
  status: GoodStatus;
  priceType: GoodRecord['priceType'];
  /** Dollars, as typed. */
  price: Amount;
  unitLabel: string;
  piecesPerUnit: Amount;
  minQty: Amount;
  maxQty: Amount;
  qtyStep: Amount;
  /** Undefined leaves dormant legacy data untouched until the baker edits this field. */
  options: string[] | undefined;
  /** Which list applies (BK-05); the other lists are cleared on save. "any" means every open day. */
  availableWhen: AvailableWhen;
  availableDates: string[];
  /** Weekday numbers as text, for Mantine's Chip group; 0 is Sunday. */
  availableWeekdays: string[];
  stockMode: GoodRecord['stockMode'];
  stock: Amount;
  instantInvoice: boolean;
  allowInspirationPhotos: boolean;
  allowCustomerNotes: boolean;
  handToCustomer: boolean;
  featured: boolean;
  showIngredients: boolean;
  /** The add-ons a good or box offers, in order (ADDON-01). Always empty on an add-on. */
  addOnIds: string[];
  /** An add-on only: a free gift customers always get and can't take off (ADDON-02). */
  alwaysIncluded: boolean;
}

export type AvailableWhen = 'any' | 'weekdays' | 'dates';

/** The most dates one good can list; the shop script refuses more. */
export const MAX_AVAILABLE_DATES = 60;

const toDollars = (cents: number | null): Amount => (cents === null ? '' : cents / 100);
const toCents = (dollars: Amount): number | null => (dollars === '' ? null : Math.round(dollars * 100));
const orBlank = (value: number | null): Amount => value ?? '';
const orNull = (value: Amount): number | null => (value === '' ? null : value);

export const blankGood = (kind: GoodKind = 'good'): GoodFormValues => ({
  kind,
  name: '',
  description: '',
  categoryId: '',
  tagIds: [],
  allergens: '',
  internalNotes: '',
  // An add-on is never sold on its own (ADDON-01).
  sellable: kind !== 'addon',
  status: 'Active',
  priceType: 'fixed',
  price: '',
  unitLabel: '',
  piecesPerUnit: '',
  minQty: '',
  maxQty: '',
  qtyStep: '',
  options: undefined,
  availableWhen: 'any',
  availableDates: [],
  availableWeekdays: [],
  stockMode: 'none',
  stock: '',
  instantInvoice: false,
  allowInspirationPhotos: false,
  allowCustomerNotes: false,
  handToCustomer: false,
  featured: false,
  showIngredients: false,
  addOnIds: [],
  alwaysIncluded: false,
});

/**
 * The good's category as the picker knows it. A category typed into the Sheet by name is matched to its ID;
 * one that's no longer in the Sheet becomes "No category", so saving isn't refused for a value the baker can't see.
 */
export function matchCategory(categoryId: string, categories: { categoryId: string; name: string }[]): string {
  const value = categoryId.trim();
  if (value === '') return '';
  const match =
    categories.find((category) => category.categoryId === value) ??
    categories.find((category) => category.name.trim().toLowerCase() === value.toLowerCase());
  return match?.categoryId ?? '';
}

const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

/**
 * The editor shows one way of choosing days. A good saved with both lists is offered only on its dates that fall on
 * its weekdays, so it opens with just those dates, which keeps it exactly as available as before.
 */
function availability(good: GoodRecord): Pick<GoodFormValues, 'availableWhen' | 'availableDates' | 'availableWeekdays'> {
  const { availableDates: dates, availableWeekdays: weekdays } = good;
  if (dates.length > 0) {
    const kept = weekdays.length > 0 ? dates.filter((date) => weekdays.includes(weekdayOf(date))) : dates;
    return { availableWhen: 'dates', availableDates: [...kept], availableWeekdays: [] };
  }
  return { availableWhen: weekdays.length > 0 ? 'weekdays' : 'any', availableDates: [], availableWeekdays: weekdays.map(String) };
}

/** Adds every day from `start` to `end` (either order). A range that would go past the limit changes nothing. */
export function addDateRange(dates: readonly string[], start: string, end: string): { dates: string[]; tooMany: boolean } {
  const [first, last] = start <= end ? [start, end] : [end, start];
  const all = new Set(dates);
  for (let day = new Date(`${first}T12:00:00Z`); day.toISOString().slice(0, 10) <= last; day.setUTCDate(day.getUTCDate() + 1)) {
    all.add(day.toISOString().slice(0, 10));
    if (all.size > MAX_AVAILABLE_DATES) return { dates: [...dates], tooMany: true };
  }
  return { dates: [...all].sort(), tooMany: false };
}

export function goodValues(good: GoodRecord): GoodFormValues {
  return {
    kind: good.kind,
    name: good.name,
    description: good.description,
    categoryId: good.categoryId,
    tagIds: [...good.tagIds],
    allergens: good.allergens,
    internalNotes: good.internalNotes,
    sellable: good.sellable,
    status: good.status,
    priceType: good.priceType,
    price: toDollars(good.price),
    unitLabel: good.unitLabel,
    piecesPerUnit: orBlank(good.piecesPerUnit),
    minQty: orBlank(good.minQty),
    maxQty: orBlank(good.maxQty),
    qtyStep: orBlank(good.qtyStep),
    options: good.options ? [...good.options] : undefined,
    ...availability(good),
    stockMode: good.stockMode,
    stock: orBlank(good.stock),
    instantInvoice: good.instantInvoice,
    allowInspirationPhotos: good.allowInspirationPhotos,
    allowCustomerNotes: good.allowCustomerNotes === true,
    handToCustomer: good.handToCustomer === true,
    featured: good.featured,
    showIngredients: good.showIngredients,
    addOnIds: [...good.addOnIds],
    alwaysIncluded: good.alwaysIncluded === true,
  };
}

export function toGoodPayload(values: GoodFormValues, goodId: string | undefined): GoodsSaveInput {
  return {
    ...(goodId ? { goodId } : {}),
    kind: values.kind,
    name: values.name.trim(),
    description: values.description.trim(),
    categoryId: values.categoryId,
    tagIds: values.tagIds,
    allergens: values.allergens.trim(),
    internalNotes: values.internalNotes.trim(),
    sellable: values.sellable,
    status: values.status,
    priceType: values.kind === 'addon' ? 'fixed' : values.priceType,
    price: values.kind === 'addon' && values.alwaysIncluded ? 0 : values.kind === 'addon' || values.priceType === 'fixed' ? toCents(values.price) : null,
    unitLabel: values.unitLabel.trim(),
    piecesPerUnit: orNull(values.piecesPerUnit),
    minQty: orNull(values.minQty),
    maxQty: orNull(values.maxQty),
    qtyStep: orNull(values.qtyStep),
    ...(values.kind === 'good' && values.options !== undefined ? { options: values.options.map((option) => option.trim()).filter(Boolean) } : {}),
    availableDates: values.availableWhen === 'dates' ? [...values.availableDates].sort() : [],
    availableWeekdays: values.availableWhen === 'weekdays' ? values.availableWeekdays.map(Number).sort((a, b) => a - b) : [],
    stockMode: values.stockMode,
    stock: values.stockMode === 'none' ? null : orNull(values.stock),
    instantInvoice: values.instantInvoice,
    allowInspirationPhotos: values.allowInspirationPhotos,
    allowCustomerNotes: values.allowCustomerNotes,
    handToCustomer: values.handToCustomer,
    featured: values.featured,
    showIngredients: values.showIngredients,
    ...(values.kind === 'addon' ? { alwaysIncluded: values.alwaysIncluded } : { addOnIds: values.addOnIds }),
  };
}

/** The good as `goods.save` writes it, for showing an edit before the Sheet answers (D-134). Photo, recipe and sort stay. */
export function withSavedGood(good: GoodRecord, saved: GoodsSaveInput): GoodRecord {
  const unique = <T,>(items: readonly T[] = []) => [...new Set(items)];
  const priceType = saved.priceType ?? 'fixed';
  const stockMode = saved.stockMode ?? 'none';
  return {
    ...good,
    name: saved.name,
    description: saved.description ?? '',
    categoryId: saved.categoryId ?? '',
    tagIds: unique(saved.tagIds),
    allergens: saved.allergens ?? '',
    internalNotes: saved.internalNotes ?? '',
    sellable: saved.sellable ?? true,
    status: saved.status ?? 'Active',
    priceType,
    price: priceType === 'fixed' ? (saved.price ?? null) : null,
    unitLabel: saved.unitLabel ?? '',
    piecesPerUnit: saved.piecesPerUnit ?? null,
    minQty: saved.minQty ?? null,
    maxQty: saved.maxQty ?? null,
    qtyStep: saved.qtyStep ?? null,
    ...(saved.options === undefined ? {} : { options: saved.options }),
    availableDates: unique(saved.availableDates).sort(),
    availableWeekdays: unique(saved.availableWeekdays).sort((a, b) => a - b),
    stockMode,
    stock: stockMode === 'none' ? null : (saved.stock ?? null),
    instantInvoice: saved.instantInvoice ?? false,
    allowInspirationPhotos: saved.allowInspirationPhotos ?? false,
    allowCustomerNotes: saved.allowCustomerNotes ?? false,
    ...(saved.handToCustomer === undefined ? {} : { handToCustomer: saved.handToCustomer }),
    showIngredients: saved.showIngredients ?? false,
    featured: saved.featured ?? good.featured,
    addOnIds: saved.addOnIds ? unique(saved.addOnIds) : good.addOnIds,
    ...(saved.alwaysIncluded === undefined ? {} : { alwaysIncluded: saved.alwaysIncluded }),
  };
}

/** A good added on this device, shown at the end of the list before the Sheet has it (D-215). */
export function newGoodRecord(goodId: string, saved: GoodsSaveInput, goods: readonly GoodRecord[]): GoodRecord {
  const blank: GoodRecord = {
    goodId,
    kind: saved.kind ?? 'good',
    name: '',
    categoryId: '',
    status: 'Active',
    sellable: true,
    priceType: 'fixed',
    price: null,
    unitLabel: '',
    piecesPerUnit: null,
    minQty: null,
    maxQty: null,
    qtyStep: null,
    availableDates: [],
    availableWeekdays: [],
    stockMode: 'none',
    stock: null,
    description: '',
    allergens: '',
    internalNotes: '',
    instantInvoice: false,
    allowInspirationPhotos: false,
    featured: false,
    sort: Math.max(0, ...goods.map((good) => good.sort)) + 1,
    imageUrl: '',
    imageFileId: '',
    images: [],
    recipeDocId: '',
    recipeUrl: '',
    yieldQty: null,
    yieldUnit: '',
    tagIds: [],
    showIngredients: false,
    addOnIds: [],
  };
  return withSavedGood(blank, saved);
}

/** The same checks the shop script makes, shown next to the field (the script still checks on save). */
export const goodRules = {
  options: (value: string[] | undefined) => {
    if (value === undefined) return null;
    const parsed = goodOptionsSchema.safeParse(value.map((option) => option.trim()).filter(Boolean));
    return parsed.success ? null : parsed.error.issues[0]?.message;
  },
  name: (value: string) => (value.trim() === '' ? 'Add a name.' : null),
  price: (value: Amount, values: GoodFormValues) => {
    if ((values.kind !== 'addon' && values.priceType !== 'fixed') || value !== '' || (values.kind === 'addon' && values.alwaysIncluded)) return null;
    return values.kind === 'addon' ? 'Add a price for this add-on. Use 0 if it’s free.' : 'Add a price, or choose “Set per order”.';
  },
  maxQty: (value: Amount, values: GoodFormValues) =>
    value !== '' && values.minQty !== '' && values.minQty > value ? 'The largest order can’t be less than the smallest.' : null,
  stock: (value: Amount, values: GoodFormValues) =>
    values.stockMode !== 'none' && value === '' ? 'Add how many you can make.' : null,
  availableWeekdays: (value: string[], values: GoodFormValues) =>
    values.availableWhen === 'weekdays' && value.length === 0 ? 'Pick at least one day of the week.' : null,
  availableDates: (value: string[], values: GoodFormValues) =>
    values.availableWhen === 'dates' && value.length === 0 ? 'Add at least one date.' : null,
};

/** The price in plain words for the Goods list. */
export function priceText(
  good: Pick<GoodRecord, 'priceType' | 'price' | 'unitLabel'>,
  formatCents: (cents: number) => string,
): string {
  switch (good.priceType) {
    case 'fixed':
      return good.price === null ? 'No price yet' : `${formatCents(good.price)}${good.unitLabel ? ` per ${good.unitLabel}` : ''}`;
    case 'variable':
      return 'Price set per order';
    case 'none':
      return 'No price';
  }
}

/** An add-on's price as customers see it: "Free" at $0 (ADDON-01). */
export const addOnPriceText = (price: number | null, formatCents: (cents: number) => string, alwaysIncluded = false): string =>
  alwaysIncluded ? 'Free gift, always included' : price === null ? 'No price yet' : price === 0 ? 'Free' : formatCents(price);

/** The goods and boxes that offer this add-on, in list order. */
export const offeredOn = (goods: readonly GoodRecord[], addOnId: string): GoodRecord[] =>
  goods.filter((good) => good.kind !== 'addon' && good.addOnIds.includes(addOnId));

export interface GoodsFilter {
  search: string;
  categoryId: string;
  status: GoodStatus | 'all';
  sellableOnly: boolean;
  /** Goods, boxes or add-ons; left out shows them all. */
  kind?: GoodKind;
}

/** Goods matching the search (name, description, allergens), category, status and the for-sale switch. */
export function filterGoods(goods: readonly GoodRecord[], filter: GoodsFilter): GoodRecord[] {
  const words = filter.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return goods.filter((good) => {
    if (filter.categoryId !== '' && good.categoryId !== filter.categoryId) return false;
    if (filter.status !== 'all' && good.status !== filter.status) return false;
    if (filter.sellableOnly && !good.sellable) return false;
    if (filter.kind !== undefined && good.kind !== filter.kind) return false;
    const haystack = `${good.name} ${good.description} ${good.allergens}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Goods the storefront shows (for sale and Active), in their storefront order. */
export const onStorefront = (goods: readonly GoodRecord[]): GoodRecord[] =>
  goods.filter((good) => good.sellable && good.status === 'Active');

/** A copy of the list with one item moved by `step` places; moves past either end change nothing. */
export function moveItem<T>(items: readonly T[], index: number, step: -1 | 1): T[] {
  const target = index + step;
  const moved = [...items];
  if (target < 0 || target >= items.length) return moved;
  [moved[index], moved[target]] = [moved[target] as T, moved[index] as T];
  return moved;
}
