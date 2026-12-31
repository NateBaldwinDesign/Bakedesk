/**
 * The public storefront reply (plan Section 10.1, P5-T01): `storefront.get`. Anyone can call it, so it
 * carries only what customers may see: never internal notes, recipes, payment handles or other customers.
 */
import { heroIconsSchema } from './heroIcons';
import { FARMSTAND_STATUSES, NOTICE_ICONS, NOTICE_REASONS } from './farmstandStatus';
import { z } from 'zod';
import type { DateProblem } from './availability';
import { shopThemeSchema, TEST_CODE_MAX } from './contracts';
import { deliveryNotesSchema } from './delivery';
import { shopHeaderSchema } from './headerLogo';
import { invoiceDataSchema } from './invoiceContracts';
import { base64Length, JPEG_BASE64 } from './drive';
import { availabilityRulesSchema, goodSchema } from './model';
import { MAX_ADDON_OPTIONS } from './goodsContracts';
import { photoUrlsSchema } from './goodPhotos';
import { formQuestionSchema, type FormQuestion } from './orderContracts';
import { publicGalleryPhotoSchema } from './galleryContracts';
import { publicReviewSchema } from './reviewContracts';
import { goodOptionSchema } from './goodOptions';

/** "Only N left" shows at this many or fewer. */
export const LOW_STOCK = 5;

/**
 * One good inside a box, to look at from the box's panel (BOX-03): never priced or ordered alone. The extra details
 * default to empty for older shop scripts. Ingredients are names only, and only when Show ingredients is on.
 */
export const boxItemSchema = z.object({
  goodId: z.string().default(''),
  name: z.string(),
  qty: z.number().int().positive(),
  imageUrl: z.string().default(''),
  imageUrls: photoUrlsSchema.optional(),
  description: z.string().default(''),
  tagIds: z.array(z.string()).default([]),
  allergens: z.string().default(''),
  ingredients: z.array(z.string()).default([]),
});
export type BoxItem = z.infer<typeof boxItemSchema>;

/**
 * An add-on a good or box offers (ADDON-01): never sold on its own. Its price is per piece of the good it's added
 * to. `stockLeft` and `dailyStock` work as on goods.
 */
export const publicAddOnSchema = z.object({
  addOnId: z.string(),
  name: z.string(),
  description: z.string().default(''),
  price: z.number().int().nonnegative(),
  imageUrl: z.string().default(''),
  imageUrls: photoUrlsSchema.optional(),
  tagIds: z.array(z.string()).default([]),
  stockLeft: z.number().int().nonnegative().nullable().default(null),
  dailyStock: z.number().int().nonnegative().nullable().default(null),
  /** A free gift that comes with every one ordered; customers can't take it off (ADDON-02). Always $0. */
  included: z.boolean().default(false),
});
export type PublicAddOn = z.infer<typeof publicAddOnSchema>;

/** A good as customers see it. `stockLeft` is set only for goods with one running total of stock. */
export const publicGoodSchema = goodSchema
  .omit({ status: true, sellable: true, stock: true, piecesPerUnit: true })
  .extend({
    description: z.string(),
    allergens: z.string(),
    imageUrl: z.string(),
    imageUrls: photoUrlsSchema.optional(),
    featured: z.boolean(),
    allowInspirationPhotos: z.boolean(),
    /** Only explicit opt-in permits item notes; older menus leave this out. */
    allowCustomerNotes: z.boolean().optional(),
    /** Delivery needs someone home to take it (DELIVERY-01). */
    handToCustomer: z.boolean().optional(),
    stockLeft: z.number().int().nonnegative().nullable(),
    /** Each day's limit for goods with `per_date` stock; null otherwise. */
    dailyStock: z.number().int().nonnegative().nullable(),
    /** The good's tags that are turned on (BK-08). Missing from older shop scripts. */
    tagIds: z.array(z.string()).default([]),
    /** Ingredient names only, and only when the baker turned on Show ingredients (BK-08). */
    ingredients: z.array(z.string()).default([]),
    /** What's in a box, like 4 Chocolate chip, with what customers see when they open each one (BOX-01, BOX-03). */
    boxContents: z.array(boxItemSchema).default([]),
    /** Its dates, its box's dates or its drop haven't started yet (BOX-02). */
    comingSoon: z.boolean().default(false),
    /** The names of the boxes on the page that it comes in (BOX-02). */
    inBoxes: z.array(z.string()).default([]),
    /** The Active add-ons customers can choose on this good, in the baker's order (ADDON-01). */
    addOns: z.array(publicAddOnSchema).default([]),
  });
export type PublicGood = z.infer<typeof publicGoodSchema>;

const count = z.number().int().nonnegative();
const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export { formQuestionSchema, type FormQuestion };

/** What the request form needs to show only days that can still be ordered (plan Section 10.1). */
export const orderingSchema = z.object({
  today: dateText,
  rules: availabilityRulesSchema,
  /** Future days that already hold requests or orders: how many, and how many of each good. */
  booked: z.array(z.object({ date: dateText, orders: count, goods: z.record(z.string(), count) })),
  questions: z.array(formQuestionSchema),
  /** Always blank now: the address is private (DELIVERY-01). Kept so older saved copies of the app still read the reply. */
  pickupAddress: z.string().default(''),
  deliveryOn: z.boolean(),
  /** Regular requests (DELIVERY-01): the fee in cents, the days with no deliveries left, and the notes customers agree to. Older scripts leave them out, and then delivery isn't offered. */
  deliveryFee: count.optional(),
  deliveryFullDates: z.array(dateText).optional(),
  deliveryNotes: deliveryNotesSchema.optional(),
  /** Off: outside a drop, goods offer only Message to order (DR-01). Older scripts always took requests. */
  requestsOn: z.boolean().default(true),
  paymentPolicyDays: z.number().int().min(0).max(365).optional(),
  termsText: z.string(),
  termsRequired: z.boolean(),
});
export type Ordering = z.infer<typeof orderingSchema>;

/**
 * A drop customers can see (BK-02): upcoming ones show what's coming, open ones take orders. Its goods already carry the
 * drop's limits, and `stockLeft` counts the drop's own amount too. Never lists who ordered.
 */
export const publicDropSchema = z.object({
  dropId: z.string(),
  name: z.string(),
  message: z.string(),
  state: z.enum(['upcoming', 'open']),
  opensOn: z.string(),
  closesOn: z.string(),
  pickupDate: z.string(),
  /** The pickup time, or its range; older scripts leave them out (DROP-PICKUP-01). */
  pickupFrom: z.string().optional(),
  pickupUntil: z.string().optional(),
  /** Missing when the drop is pickup only (DELIVERY-01). The area itself is never sent. */
  delivery: z.object({ fee: count, full: z.boolean(), from: z.string(), until: z.string() }).optional(),
  goods: z.array(publicGoodSchema),
  /** The photo behind the drop's hero, or '' (DR-01). */
  photoUrl: z.string().default(''),
  /** The goods the drop features while it's open, in the drop's order (DR-01). */
  featured: z.array(z.string()).default([]),
  /** The drop's own colors, built by the shop script, or null for the shop's (DR-02). */
  theme: shopThemeSchema.nullable().default(null),
  /** The drop's own hero icons, or null for the shop's (SF-HEROICONS-01). */
  heroIcons: heroIconsSchema.nullish().catch(null),
  /** True when the baker hides the farmstand while this drop is open; missing for older shop scripts (SF-DROP-FARMSTAND-01). */
  hideFarmstand: z.boolean().optional(),
  /** The short name in the drop page's address, `/drops/{slug}`; missing from older shop scripts (SITE-02). */
  slug: z.string().optional(),
});
export type PublicDrop = z.infer<typeof publicDropSchema>;

/**
 * An ended drop: the same details as a drop on sale, so its page reuses the drop page with ordering off (SITE-02).
 * Copies from shop script 0.108.0 held only the slug, name, pickup date and photo, so the rest have defaults.
 */
export const pastDropSchema = publicDropSchema.extend({
  state: z.literal('closed').default('closed'),
  dropId: z.string().default(''),
  message: z.string().default(''),
  opensOn: z.string().default(''),
  closesOn: z.string().default(''),
  goods: z.array(publicGoodSchema).default([]),
  slug: z.string(),
});
export type PastDrop = z.infer<typeof pastDropSchema>;

/** How many ended drops the storefront data lists, newest first (owner's choice, D-224). */
export const PAST_DROPS_MAX = 24;

/** Longest shop location the baker can save, like “Prescott Valley, AZ”. */
export const HERO_LOCATION_MAX = 60;
/** The landing page headline and words (LANDING-01). */
export const LANDING_TITLE_MAX = 80;
export const LANDING_TEXT_MAX = 280;

/** Longest hero eyebrow, the small line above the headline (D-145). */
export const HERO_EYEBROW_MAX = 60;

/** How the logo on the hero's cover photo is cut (HERO-LOGO-01). Circle is the default. */
export const HERO_LOGO_SHAPES = ['circle', 'rounded', 'square'] as const;
export type HeroLogoShape = (typeof HERO_LOGO_SHAPES)[number];

/** The saved shape, or a circle when the cell is blank or was typed into the Sheet wrong. */
export function heroLogoShapeOf(value: string | undefined): HeroLogoShape {
  const trimmed = (value ?? '').trim().toLowerCase();
  return HERO_LOGO_SHAPES.find((shape) => shape === trimmed) ?? 'circle';
}

/** Which logo the storefront header shows: the main logo from Brand, or one of two header logos (SF-HEADER-01, SF-HEADER-02). */
export const HEADER_LOGOS = ['logo', 'header', 'header2'] as const;
export type HeaderLogo = (typeof HEADER_LOGOS)[number];

export const socialLinkSchema = z.object({ label: z.string(), url: z.string() });

/** Which storefront sections show (VIS-01). Reviews and Have any requests? keep their own switches; hero and footer always show. */
export const storefrontSectionsSchema = z.object({
  upcomingDrop: z.boolean().default(true),
  featured: z.boolean().default(true),
  menu: z.boolean().default(true),
  about: z.boolean().default(true),
  gallery: z.boolean().default(true),
  policies: z.boolean().default(true),
  faq: z.boolean().default(true),
});
export type StorefrontSections = z.infer<typeof storefrontSectionsSchema>;

/**
 * The farmstand customers see (FS-01): bought in person only, so there is nothing to order. The storefront compares
 * `openUntil` with the device clock, so a cached copy never shows it open after closing time.
 */
export const publicFarmstandSchema = z.object({
  /** ISO time it closes itself; blank when closed. */
  openUntil: z.string().default(''),
  /**
   * Closed for weather or an event (FS-NOTICE-01), until `until` by the device clock; null when there's no notice.
   * Unknown reasons or icons from a newer shop script fall back instead of breaking the page.
   */
  notice: z
    .object({
      reason: z.enum(NOTICE_REASONS).catch('other'),
      icon: z.enum(NOTICE_ICONS).catch('alert'),
      message: z.string().default(''),
      until: z.string(),
    })
    .nullable()
    .default(null),
  location: z.string().default(''),
  photoUrl: z.string().default(''),
  items: z.array(
    z.object({
      good: publicGoodSchema,
      status: z.enum(FARMSTAND_STATUSES),
      qty: z.number().int().min(0).nullable().default(null),
    }),
  ),
});
export type PublicFarmstand = z.infer<typeof publicFarmstandSchema>;

/**
 * One of the newest blog posts on the landing page (BLOG-03). Kept here, not in `blogContracts`, so the storefront
 * and invoice pages don't carry the blog's other rules.
 */
export const latestPostSchema = z.object({
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  coverUrl: z.string(),
  coverAlt: z.string(),
  publishedOn: z.string(),
  /** The post's category name for its card (BLOG-29); older shop scripts leave it out. */
  categoryName: z.string().optional(),
});
export type LatestPost = z.infer<typeof latestPostSchema>;

/** A published blog page as the shop's pages link to it (PAGES-01): at `/blog/{slug}/`. */
export const blogPageLinkSchema = z.object({ slug: z.string(), title: z.string(), inMenu: z.boolean() });
export type BlogPageLink = z.infer<typeof blogPageLinkSchema>;

export const storefrontDataSchema = z.object({
  shop: z.object({
    name: z.string(),
    tagline: z.string(),
    /** SF-R06 hero and special request panel words. Defaults keep older shop scripts and cached pages working. */
    heroText: z.string().default(''),
    /** The baker's own small line above the headline; blank shows the shop name (D-145). */
    heroEyebrow: z.string().default(''),
    /** The three icons in the hero's arc; null shows the defaults, also for older shop scripts (SF-HEROICONS-01). */
    heroIcons: heroIconsSchema.nullish().catch(null),
    showLeadTime: z.boolean().default(true),
    showHandoff: z.boolean().default(true),
    /** The town the baker shows with a map pin in the hero; blank when that fact is off. */
    location: z.string().default(''),
    /** The logo's shape on the cover photo; null when the baker has it off, and for older shop scripts (HERO-LOGO-01). */
    heroLogoShape: z.enum(HERO_LOGO_SHAPES).nullable().default(null),
    ctaOn: z.boolean().default(true),
    ctaTitle: z.string().default(''),
    ctaText: z.string().default(''),
    ctaButton: z.string().default(''),
    /** SF-R10: the Customer reviews section and its Write a review button. Off for older shop scripts. */
    reviewsOn: z.boolean().default(false),
    /** The retired News banner (BANNER-02, D-157): always blank now; kept so older copies still read. */
    announcement: z.string().default(''),
    /** Visible sections (VIS-01, D-158). Every section shows for older shop scripts. */
    sections: storefrontSectionsSchema.default({
      upcomingDrop: true, featured: true, menu: true, about: true, gallery: true, policies: true, faq: true,
    }),
    paused: z.boolean(),
    currency: z.string(),
    logoUrl: z.string(),
    ...shopHeaderSchema.shape,
    coverUrl: z.string(),
    /** The landing page's own headline, words and wide photo (LANDING-01); blank for older shop scripts. */
    landingTitle: z.string().default(''),
    landingText: z.string().default(''),
    landingPhotoUrl: z.string().default(''),
    aboutText: z.string(),
    aboutImageUrl: z.string(),
    /**
     * The retired Full story link (BLOG-26): scripts 0.120.0 to 0.125.0 send it, newer ones don't, and nothing reads it.
     * Read our full story now goes to the Our story page (PAGES-01, D-254).
     */
    aboutLinkUrl: z.string().optional(),
    policiesText: z.string(),
    contactEmail: z.string(),
    contactPhone: z.string(),
    socialLinks: z.array(socialLinkSchema),
    /** Footer small print, like a license number or LLC name; missing from older shop scripts (BRAND-DETAILS-01). */
    businessDetails: z.string().default(''),
  }),
  theme: shopThemeSchema,
  categories: z.array(z.object({ categoryId: z.string(), name: z.string(), description: z.string() })),
  goods: z.array(publicGoodSchema),
  /** Tags that are turned on and used by at least one good, in the baker's order (BK-08). */
  tags: z.array(z.object({ tagId: z.string(), name: z.string() })).default([]),
  faq: z.array(z.object({ faqId: z.string(), question: z.string(), answer: z.string() })),
  /** SF-R03: 3 to 6 photos, or none. */
  gallery: z.array(publicGalleryPhotoSchema).default([]),
  /** SF-R10: the reviews the baker picked, best first. */
  reviews: z.array(publicReviewSchema).default([]),
  ordering: orderingSchema,
  /** The drop the storefront is about: at most one since DR-01 (open first, else the next). Missing from older shop scripts. */
  drops: z.array(publicDropSchema).optional(),
  /** The farmstand (FS-01, D-155); null when the baker has it off or it has no goods, and for older shop scripts. */
  farmstand: publicFarmstandSchema.nullable().default(null),
  /** Drops that have ended, newest first, so an old drop page can say it has ended (SITE-02). Missing from older shop scripts. */
  pastDrops: z.array(pastDropSchema).optional(),
  /** The newest blog posts, for the landing page (BLOG-03). Missing from older shop scripts. */
  blogLatest: z.array(latestPostSchema).optional(),
  /** The blog's published pages, like Our story, for the site menu and Read our full story (PAGES-01). Missing from older shop scripts. */
  blogPages: z.array(blogPageLinkSchema).default([]),
  /** True only when the shop script accepted the test link's code (TEST-01). Older scripts and the published copy say false. */
  testMode: z.boolean().optional(),
});
export type StorefrontData = z.infer<typeof storefrontDataSchema>;

export { TEST_CODE_MAX };
const testCodeSchema = z.string().trim().max(TEST_CODE_MAX).optional();

/** storefront.get: an optional test link code (TEST-01). Anything else is ignored, so older pages keep working. */
export const storefrontGetPayload = z.object({ testCode: testCodeSchema }).catch({});

/* ---------- order.submit ---------- */

/** Why a day can't be requested, written for customers. */
export function requestDateText(problem: DateProblem): string {
  switch (problem) {
    case 'paused':
      return 'We’re not taking new orders right now. Please check back soon.';
    case 'full':
      return 'That day just filled up. Please choose another day.';
    case 'blocked':
    case 'too_soon':
    case 'too_far':
      return 'We can’t take orders for that day. Please choose another day.';
  }
}

/** Length caps from plan Section 5.4. */
export const SUBMIT_LIMITS = { name: 80, email: 254, phone: 40, address: 200, notes: 1000, answer: 500, itemNote: 500, lines: 30 } as const;
/** Plan Section 5.4: up to 3 inspiration photos, each at most 800 KB after the phone shrinks it to 1,280 px. */
export const REQUEST_PHOTOS = { max: 3, maxBytes: 800 * 1024, maxSide: 1280 } as const;
/** Forms sent faster than this are almost certainly bots, so they are dropped quietly. */
export const MIN_FILL_MS = 3000;

export const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const phoneDigits = (value: string) => value.replace(/\D/g, '');

export const orderSubmitPayload = z.object({
  customer: z
    .object({
      name: z.string().trim().min(1, 'Please add your name.').max(SUBMIT_LIMITS.name),
      email: z
        .string()
        .trim()
        .max(SUBMIT_LIMITS.email)
        .refine((value) => value === '' || looksLikeEmail(value), 'Please use an email address like you@example.com.'),
      phone: z.string().trim().max(SUBMIT_LIMITS.phone),
    })
    .refine((customer) => customer.email !== '' || phoneDigits(customer.phone).length >= 7, 'Please add an email or a phone number.'),
  dueDate: dateText,
  fulfillment: z.enum(['pickup', 'delivery']),
  address: z.string().trim().max(SUBMIT_LIMITS.address),
  lines: z
    .array(
      z.object({
        goodId: z.string().trim().min(1).max(64),
        qty: z.number().int().positive().max(10_000),
        note: z.string().trim().max(SUBMIT_LIMITS.itemNote),
        option: goodOptionSchema.optional(),
        /** The add-ons chosen on this good; the shop script checks and prices them (ADDON-01). */
        addOnIds: z
          .array(z.string().trim().min(1).max(64))
          .max(MAX_ADDON_OPTIONS)
          .refine((ids) => new Set(ids).size === ids.length, 'Each add-on can be added once.')
          .optional(),
      }),
    )
    .min(1, 'Your cart is empty.')
    .max(SUBMIT_LIMITS.lines),
  answers: z.array(z.object({ questionId: z.string().max(64), value: z.string().trim().max(SUBMIT_LIMITS.answer) })).max(50),
  notes: z.string().trim().max(SUBMIT_LIMITS.notes),
  termsAccepted: z.boolean(),
  /** Inspiration photos, as JPEG base64. Saved only when a chosen good allows them. */
  photos: z
    .array(
      z
        .string()
        .max(base64Length(REQUEST_PHOTOS.maxBytes), 'One of your photos is too big. Please choose a smaller one.')
        .regex(JPEG_BASE64, 'Photos must be JPEG images.'),
    )
    .max(REQUEST_PHOTOS.max, `You can add up to ${REQUEST_PHOTOS.max} photos.`)
    .default([]),
  /** The hidden honeypot field; people never see it, so it stays blank. */
  website: z.string().max(500),
  /** How long the form was open, in milliseconds. */
  elapsedMs: z.number().nonnegative(),
  /** Delivery only (DELIVERY-01): the fee in cents the customer saw, refused when it changed, and the ticked notes. */
  deliveryFee: z.number().int().nonnegative().optional(),
  deliveryNotesAccepted: z.boolean().optional(),
  /** Set when ordering from a drop (BK-02): its pickup day applies; the baker still reviews the order (D-175). */
  dropId: z.string().max(64).optional(),
  /** The test link code (TEST-01). Only the shop script decides whether it makes a test order. */
  testCode: testCodeSchema,
});
export type OrderSubmitInput = z.infer<typeof orderSubmitPayload>;

export const orderSubmitDataSchema = z.object({
  /** Blank only when the request was quietly dropped as spam. */
  orderNumber: z.string(),
  /** Cents, or null when the baker sets the price. */
  total: z.number().int().nullable(),
  /** The private order page code (P5-T03); blank for dropped spam and older scripts. */
  orderToken: z.string().default(''),
  /** The order's payment details (PAY-CHECKOUT-03), so checkout can show payment options without a second call. Missing from older scripts. */
  invoice: invoiceDataSchema.optional(),
});
export type OrderSubmitData = z.infer<typeof orderSubmitDataSchema>;
