/** The good editor's form values and how they map to and from `goods.save` (plan Section 7, P3-T01). */
import type { GoodRecord, GoodsSaveInput, GoodStatus } from '../../logic/goodsContracts';

type Amount = number | '';

export interface ChoiceValues {
  key: string;
  label: string;
  /** Dollars, as typed; blank means no change. */
  priceChange: Amount;
}

export interface OptionValues {
  key: string;
  name: string;
  required: boolean;
  choices: ChoiceValues[];
}

export interface GoodFormValues {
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
  options: OptionValues[];
  /** Which list applies (BK-05); the other lists are cleared on save. "any" means every open day. */
  availableWhen: AvailableWhen;
  availableDates: string[];
  /** Weekday numbers as text, for Mantine's Chip group; 0 is Sunday. */
  availableWeekdays: string[];
  stockMode: GoodRecord['stockMode'];
  stock: Amount;
  instantInvoice: boolean;
  allowInspirationPhotos: boolean;
  featured: boolean;
  showIngredients: boolean;
}

export type AvailableWhen = 'any' | 'weekdays' | 'dates';

/** The most dates one good can list; the shop script refuses more. */
export const MAX_AVAILABLE_DATES = 60;

let nextKey = 0;
const newKey = () => `item-${(nextKey += 1)}`;

const toDollars = (cents: number | null): Amount => (cents === null ? '' : cents / 100);
const toCents = (dollars: Amount): number | null => (dollars === '' ? null : Math.round(dollars * 100));
const orBlank = (value: number | null): Amount => value ?? '';
const orNull = (value: Amount): number | null => (value === '' ? null : value);

export const newChoice = (): ChoiceValues => ({ key: newKey(), label: '', priceChange: '' });
export const newOption = (): OptionValues => ({ key: newKey(), name: '', required: true, choices: [newChoice()] });

export const blankGood = (): GoodFormValues => ({
  name: '',
  description: '',
  categoryId: '',
  tagIds: [],
  allergens: '',
  internalNotes: '',
  sellable: true,
  status: 'Active',
  priceType: 'fixed',
  price: '',
  unitLabel: '',
  piecesPerUnit: '',
  minQty: '',
  maxQty: '',
  qtyStep: '',
  options: [],
  availableWhen: 'any',
  availableDates: [],
  availableWeekdays: [],
  stockMode: 'none',
  stock: '',
  instantInvoice: false,
  allowInspirationPhotos: false,
  featured: false,
  showIngredients: false,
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
    options: good.options.map((group) => ({
      key: newKey(),
      name: group.name,
      required: group.required,
      choices: group.choices.map((choice) => ({ key: newKey(), label: choice.label, priceChange: toDollars(choice.priceChange) })),
    })),
    ...availability(good),
    stockMode: good.stockMode,
    stock: orBlank(good.stock),
    instantInvoice: good.instantInvoice,
    allowInspirationPhotos: good.allowInspirationPhotos,
    featured: good.featured,
    showIngredients: good.showIngredients,
  };
}

export function toGoodPayload(values: GoodFormValues, goodId: string | undefined): GoodsSaveInput {
  return {
    ...(goodId ? { goodId } : {}),
    name: values.name.trim(),
    description: values.description.trim(),
    categoryId: values.categoryId,
    tagIds: values.tagIds,
    allergens: values.allergens.trim(),
    internalNotes: values.internalNotes.trim(),
    sellable: values.sellable,
    status: values.status,
    priceType: values.priceType,
    price: values.priceType === 'fixed' ? toCents(values.price) : null,
    unitLabel: values.unitLabel.trim(),
    piecesPerUnit: orNull(values.piecesPerUnit),
    minQty: orNull(values.minQty),
    maxQty: orNull(values.maxQty),
    qtyStep: orNull(values.qtyStep),
    options: values.options.map((group) => ({
      name: group.name.trim(),
      required: group.required,
      choices: group.choices.map((choice) => ({ label: choice.label.trim(), priceChange: toCents(choice.priceChange) ?? 0 })),
    })),
    availableDates: values.availableWhen === 'dates' ? [...values.availableDates].sort() : [],
    availableWeekdays: values.availableWhen === 'weekdays' ? values.availableWeekdays.map(Number).sort((a, b) => a - b) : [],
    stockMode: values.stockMode,
    stock: values.stockMode === 'none' ? null : orNull(values.stock),
    instantInvoice: values.instantInvoice,
    allowInspirationPhotos: values.allowInspirationPhotos,
    featured: values.featured,
    showIngredients: values.showIngredients,
  };
}

const repeats = (texts: string[], text: string) =>
  texts.filter((other) => other.trim().toLowerCase() === text.trim().toLowerCase()).length > 1;

/** The same checks the shop script makes, shown next to the field (the script still checks on save). */
export const goodRules = {
  name: (value: string) => (value.trim() === '' ? 'Add a name.' : null),
  price: (value: Amount, values: GoodFormValues) =>
    values.priceType === 'fixed' && value === '' ? 'Add a price, or choose “Set per order”.' : null,
  maxQty: (value: Amount, values: GoodFormValues) =>
    value !== '' && values.minQty !== '' && values.minQty > value ? 'The largest order can’t be less than the smallest.' : null,
  stock: (value: Amount, values: GoodFormValues) =>
    values.stockMode !== 'none' && value === '' ? 'Add how many you can make.' : null,
  availableWeekdays: (value: string[], values: GoodFormValues) =>
    values.availableWhen === 'weekdays' && value.length === 0 ? 'Pick at least one day of the week.' : null,
  availableDates: (value: string[], values: GoodFormValues) =>
    values.availableWhen === 'dates' && value.length === 0 ? 'Add at least one date.' : null,
  options: {
    name: (value: string, values: GoodFormValues) => {
      if (value.trim() === '') return 'Give the option a name, like Flavor.';
      return repeats(
        values.options.map((group) => group.name),
        value,
      )
        ? 'Two options have this name.'
        : null;
    },
    choices: {
      label: (value: string) => (value.trim() === '' ? 'Give the choice a name.' : null),
    },
  },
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

export interface GoodsFilter {
  search: string;
  categoryId: string;
  status: GoodStatus | 'all';
  sellableOnly: boolean;
}

/** Goods matching the search (name, description, allergens), category, status and the for-sale switch. */
export function filterGoods(goods: readonly GoodRecord[], filter: GoodsFilter): GoodRecord[] {
  const words = filter.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return goods.filter((good) => {
    if (filter.categoryId !== '' && good.categoryId !== filter.categoryId) return false;
    if (filter.status !== 'all' && good.status !== filter.status) return false;
    if (filter.sellableOnly && !good.sellable) return false;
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
