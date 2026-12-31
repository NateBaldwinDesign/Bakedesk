/** The drop editor's form values and what they become when saved (BK-02). */
import { addDays } from '../../logic/availability';
import { DELIVERY_LIMITS, type DropDeliveryChoice } from '../../logic/delivery';
import type { Drop, DropColors, DropsSaveInput } from '../../logic/dropContracts';
import { dropDatesProblem, isDropSlug } from '../../logic/drops';
import { pickupTimesProblem } from '../../logic/pickupTimes';
import { DEFAULT_HERO_ICONS, type HeroIcons } from '../../logic/heroIcons';

export interface DropItemValues {
  goodId: string;
  /** Text, so a blank box means "use the good's own". */
  minQty: string;
  maxQty: string;
  qty: string;
  /** Shown in the drop's Featured items while it's open (DR-01). */
  featured: boolean;
}

export interface DropFormValues {
  name: string;
  message: string;
  pickupDate: string;
  /** The pickup time, or the start and end of a range; blank for none (DROP-PICKUP-01). */
  pickupFrom: string;
  pickupUntil: string;
  /** The drop's own pickup instructions instead of the shop's (DELIVERY-01); on and blank means none. */
  ownPickupInstructions: boolean;
  pickupInstructions: string;
  delivery: DropDeliveryChoice;
  /** Dollars, and a count; blank uses the shop's setting. */
  deliveryFee: number | string;
  deliveryLimit: number | string;
  deliveryFrom: string;
  deliveryUntil: string;
  opensOn: string;
  closesOn: string;
  items: DropItemValues[];
  /** The drop's own colors (DR-02); off means the shop's own. Text as typed, checked on save. */
  colorsOn: boolean;
  accent: string;
  tint: string;
  exactLight: boolean;
  exactDark: boolean;
  /** Blank means no secondary color. */
  secondary: string;
  /** The drop's own icons in the arc behind the hero (SF-HEROICONS-01); off means the shop's own. */
  heroIconsOn: boolean;
  heroIcons: HeroIcons;
  /** A test drop shows only through the test link (TEST-01). */
  test: boolean;
  hideFarmstand: boolean;
  /** The drop page's short name (SITE-02); blank means the shop script makes one from the name. */
  slug: string;
}

const NO_COLORS = { colorsOn: false, accent: '', tint: '', exactLight: false, exactDark: false, secondary: '' };
const SHOP_HANDOFF = {
  ownPickupInstructions: false,
  pickupInstructions: '',
  delivery: 'shop' as DropDeliveryChoice,
  deliveryFee: '' as number | string,
  deliveryLimit: '' as number | string,
  deliveryFrom: '',
  deliveryUntil: '',
};
const NO_HERO_ICONS = { heroIconsOn: false, heroIcons: [...DEFAULT_HERO_ICONS] as HeroIcons };

const limitText = (value: number | null) => (value === null ? '' : String(value));
const limit = (text: string) => (text.trim() === '' ? null : Math.max(1, Math.round(Number(text))));

/** A number box's value, or null when it's blank. */
const numberIn = (value: number | string) => (String(value).trim() === '' ? null : Number(value));

/** A typed color as #RRGGBB, or null. Kept here so the form doesn't load the color engine. */
function hexColor(text: string): string | null {
  const value = text.trim();
  const short = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toUpperCase();
  const long = /^#?([0-9a-f]{6})$/i.exec(value);
  return long ? `#${long[1]}`.toUpperCase() : null;
}

const tintColor = (text: string) => (text.trim().toLowerCase() === 'none' ? 'none' : hexColor(text));
const secondaryColor = (text: string) => (text.trim() === '' ? 'none' : tintColor(text));

function dropColors(values: DropFormValues): DropColors | null {
  const accent = hexColor(values.accent);
  const tint = tintColor(values.tint);
  const secondary = secondaryColor(values.secondary);
  if (!values.colorsOn || !accent || !tint || !secondary) return null;
  return { accent, tint, exactLight: values.exactLight, exactDark: values.exactDark, secondary };
}

export function newDropValues(today: string): DropFormValues {
  return { name: '', message: '', opensOn: today, closesOn: addDays(today, 6), pickupDate: addDays(today, 7), pickupFrom: '', pickupUntil: '', items: [], test: false, hideFarmstand: false, slug: '', ...SHOP_HANDOFF, ...NO_COLORS, ...NO_HERO_ICONS };
}

export function dropFormValues(drop: Drop): DropFormValues {
  return {
    name: drop.name,
    message: drop.message,
    pickupDate: drop.pickupDate,
    pickupFrom: drop.pickupFrom ?? '',
    pickupUntil: drop.pickupUntil ?? '',
    ownPickupInstructions: drop.ownPickupInstructions === true,
    pickupInstructions: drop.pickupInstructions ?? '',
    delivery: drop.delivery ?? 'shop',
    deliveryFee: drop.deliveryFee == null ? '' : drop.deliveryFee / 100,
    deliveryLimit: drop.deliveryLimit ?? '',
    deliveryFrom: drop.deliveryFrom ?? '',
    deliveryUntil: drop.deliveryUntil ?? '',
    opensOn: drop.opensOn,
    closesOn: drop.closesOn,
    items: drop.goods.map((item) => ({ goodId: item.goodId, minQty: limitText(item.minQty), maxQty: limitText(item.maxQty), qty: limitText(item.qty), featured: item.featured })),
    ...(drop.colors
      ? { colorsOn: true, ...drop.colors, secondary: drop.colors.secondary === 'none' ? '' : drop.colors.secondary }
      : NO_COLORS),
    ...(drop.heroIcons ? { heroIconsOn: true, heroIcons: drop.heroIcons } : NO_HERO_ICONS),
    test: drop.test === true,
    hideFarmstand: drop.hideFarmstand === true,
    slug: drop.slug ?? '',
  };
}

export function dropPayload(dropId: string, values: DropFormValues, ended: boolean): DropsSaveInput {
  return {
    dropId,
    name: values.name.trim(),
    message: values.message.trim(),
    pickupDate: values.pickupDate,
    pickupFrom: values.pickupFrom,
    pickupUntil: values.pickupUntil,
    ownPickupInstructions: values.ownPickupInstructions,
    pickupInstructions: values.pickupInstructions.trim(),
    delivery: values.delivery,
    deliveryFee: numberIn(values.deliveryFee) === null ? null : Math.round(Number(values.deliveryFee) * 100),
    deliveryLimit: numberIn(values.deliveryLimit),
    deliveryFrom: values.deliveryFrom,
    deliveryUntil: values.deliveryUntil,
    opensOn: values.opensOn,
    closesOn: values.closesOn,
    goods: values.items.map((item) => ({ goodId: item.goodId, minQty: limit(item.minQty), maxQty: limit(item.maxQty), qty: limit(item.qty), featured: item.featured })),
    ended,
    colors: dropColors(values),
    heroIcons: values.heroIconsOn ? values.heroIcons : null,
    test: values.test,
    hideFarmstand: values.hideFarmstand,
    slug: values.slug.trim().toLowerCase(),
  };
}

/**
 * A drop ended early with End drop now stays ended until the baker changes when orders open or close;
 * then the dates decide again, so moving the close day later reopens it.
 */
export function staysEnded(saved: Drop | undefined, values: DropFormValues): boolean {
  return saved !== undefined && saved.ended && values.opensOn === saved.opensOn && values.closesOn === saved.closesOn;
}

/** The first thing to fix, in plain words, or null when the drop can be saved. `takenSlugs` are other drops' page addresses. */
export function dropFormProblem(values: DropFormValues, takenSlugs: readonly string[] = []): string | null {
  if (values.name.trim() === '') return 'Give the drop a name.';
  const slug = values.slug.trim().toLowerCase();
  if (slug !== '' && !isDropSlug(slug)) return 'Use only letters, numbers and dashes in the page address, like holiday-pies-2026.';
  if (slug !== '' && takenSlugs.includes(slug)) return 'Another drop already uses that page address. Choose a different one.';
  if (values.items.length === 0) return 'Add at least one good.';
  if ([values.opensOn, values.closesOn, values.pickupDate].some((date) => date === '')) return 'Fill in all three dates.';
  for (const item of values.items) {
    const min = limit(item.minQty);
    const max = limit(item.maxQty);
    if (min !== null && max !== null && min > max) return 'The most a customer can order can’t be less than the least.';
  }
  if (values.colorsOn && !hexColor(values.accent)) return 'Choose an accent color for the drop’s colors.';
  if (values.colorsOn && !tintColor(values.tint)) return 'Choose a background tint for the drop’s colors, or No tint.';
  if (values.colorsOn && !secondaryColor(values.secondary)) return 'Choose a secondary color for the drop’s colors, or None.';
  const deliveryLimit = numberIn(values.deliveryLimit);
  if (deliveryLimit !== null && !(Number.isInteger(deliveryLimit) && deliveryLimit >= 1 && deliveryLimit <= DELIVERY_LIMITS.perDay))
    return `Use a delivery limit from 1 to ${DELIVERY_LIMITS.perDay}, or leave it blank.`;
  const deliveryFee = numberIn(values.deliveryFee);
  if (deliveryFee !== null && !(deliveryFee >= 0 && deliveryFee * 100 <= DELIVERY_LIMITS.fee)) return `Use a delivery fee from $0 to $${DELIVERY_LIMITS.fee / 100}, or leave it blank.`;
  const deliveryTimes = pickupTimesProblem({ pickupFrom: values.deliveryFrom, pickupUntil: values.deliveryUntil });
  return dropDatesProblem(values) ?? deliveryTimes?.replaceAll('Pickup', 'Delivery') ?? null;
}
