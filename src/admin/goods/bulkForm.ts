/** The bulk edit page's form values and the changes they send to `goods.bulkUpdate` (GOODS-BULK-01). */
import type { GoodRecord, GoodsBulkChangesInput, GoodStatus } from '../../logic/goodsContracts';
import type { AvailableWhen } from './goodForm';

type Amount = number | '';
/** "keep" leaves each good's own value as it is. */
export const KEEP = 'keep';
type Keep = typeof KEEP;
export type OnOff = Keep | 'on' | 'off';

export interface BulkFormValues {
  tagMode: Keep | 'addRemove' | 'replace';
  addTagIds: string[];
  removeTagIds: string[];
  replaceTagIds: string[];
  /** A category ID, '' for no category, or "keep". */
  categoryId: string;
  sellable: OnOff;
  featured: OnOff;
  status: Keep | GoodStatus;
  allowInspirationPhotos: OnOff;
  priceType: Keep | GoodRecord['priceType'];
  /** Dollars, as typed. */
  price: Amount;
  /** Blank keeps each good's own unit. */
  unitLabel: string;
  /** Blank keeps each good's own number. */
  minQty: Amount;
  maxQty: Amount;
  qtyStep: Amount;
  availableWhen: Keep | AvailableWhen;
  availableDates: string[];
  availableWeekdays: string[];
  stockMode: Keep | GoodRecord['stockMode'];
  stock: Amount;
  changeAllergens: boolean;
  allergens: string;
  showIngredients: OnOff;
}

export const blankBulk = (): BulkFormValues => ({
  tagMode: KEEP,
  addTagIds: [],
  removeTagIds: [],
  replaceTagIds: [],
  categoryId: KEEP,
  sellable: KEEP,
  featured: KEEP,
  status: KEEP,
  allowInspirationPhotos: KEEP,
  priceType: KEEP,
  price: '',
  unitLabel: '',
  minQty: '',
  maxQty: '',
  qtyStep: '',
  availableWhen: KEEP,
  availableDates: [],
  availableWeekdays: [],
  stockMode: KEEP,
  stock: '',
  changeAllergens: false,
  allergens: '',
  showIngredients: KEEP,
});

const onOff = (value: OnOff) => (value === KEEP ? undefined : value === 'on');
const amount = (value: Amount) => (value === '' ? undefined : value);

function tagChanges(values: BulkFormValues): GoodsBulkChangesInput['tags'] {
  switch (values.tagMode) {
    case KEEP:
      return undefined;
    case 'addRemove':
      return { mode: 'addRemove', add: values.addTagIds, remove: values.removeTagIds };
    case 'replace':
      return { mode: 'replace', tagIds: values.replaceTagIds };
  }
}

function offerOn(values: BulkFormValues): GoodsBulkChangesInput['offerOn'] {
  switch (values.availableWhen) {
    case KEEP:
      return undefined;
    case 'any':
      return { when: 'any' };
    case 'weekdays':
      return { when: 'weekdays', weekdays: values.availableWeekdays.map(Number).sort((a, b) => a - b) };
    case 'dates':
      return { when: 'dates', dates: [...values.availableDates].sort() };
  }
}

/** Only what the baker set; everything left as is stays out, so each good keeps its own value. */
export function toBulkChanges(values: BulkFormValues): GoodsBulkChangesInput {
  const changes: GoodsBulkChangesInput = {
    tags: tagChanges(values),
    categoryId: values.categoryId === KEEP ? undefined : values.categoryId,
    sellable: onOff(values.sellable),
    featured: onOff(values.featured),
    status: values.status === KEEP ? undefined : values.status,
    allowInspirationPhotos: onOff(values.allowInspirationPhotos),
    price:
      values.priceType === KEEP
        ? undefined
        : {
            priceType: values.priceType,
            price: values.priceType === 'fixed' && values.price !== '' ? Math.round(values.price * 100) : null,
            ...(values.unitLabel.trim() === '' ? {} : { unitLabel: values.unitLabel.trim() }),
          },
    minQty: amount(values.minQty),
    maxQty: amount(values.maxQty),
    qtyStep: amount(values.qtyStep),
    offerOn: offerOn(values),
    stock:
      values.stockMode === KEEP
        ? undefined
        : { stockMode: values.stockMode, stock: values.stockMode === 'none' || values.stock === '' ? null : values.stock },
    allergens: values.changeAllergens ? values.allergens.trim() : undefined,
    showIngredients: onOff(values.showIngredients),
  };
  return Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
}

export const hasBulkChanges = (values: BulkFormValues) => Object.keys(toBulkChanges(values)).length > 0;

/** The first field to fix before saving, with the same words the good editor uses. */
export function bulkProblem(values: BulkFormValues): { field: keyof BulkFormValues; message: string } | null {
  if (values.priceType === 'fixed' && values.price === '') return { field: 'price', message: 'Add a price, or choose “Set per order”.' };
  if (values.minQty !== '' && values.maxQty !== '' && values.minQty > values.maxQty) {
    return { field: 'maxQty', message: 'The largest order can’t be less than the smallest.' };
  }
  if (values.availableWhen === 'weekdays' && values.availableWeekdays.length === 0) {
    return { field: 'availableWeekdays', message: 'Pick at least one day of the week.' };
  }
  if (values.availableWhen === 'dates' && values.availableDates.length === 0) {
    return { field: 'availableDates', message: 'Add at least one date.' };
  }
  if (values.stockMode !== KEEP && values.stockMode !== 'none' && values.stock === '') {
    return { field: 'stock', message: 'Add how many you can make.' };
  }
  return null;
}
