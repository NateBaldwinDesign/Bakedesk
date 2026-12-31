/**
 * The shop Sheet's tabs, columns and default Settings (plan Section 4). The only place tab and column
 * names are written down; the shop script's `setup` and every reader use these.
 */
import { DEFAULT_ACCENT, DEFAULT_TINT } from './colorInput';
import { DEFAULT_DELIVERY_NOTES } from './delivery';
import { DEFAULT_EMAIL_SIGNOFF, EMAIL_LOGO_HEIGHT } from './email';
import { DEFAULT_THANK_YOU } from './thankYouTemplate';

/** Bump when a tab or column is added, so `setup` can record which layout the Sheet has. */
export const SCHEMA_VERSION = 25;

/** Settings rows an older version made and setup now removes: ntfy (D-069), then Telegram phone alerts (D-113). */
export const RETIRED_SETTINGS = [
  'ntfy_topic',
  'ntfy_token',
  'push_provider',
  'telegram_token',
  'telegram_bot',
  'telegram_chat_id',
  'telegram_chat_name',
] as const;

const STAMPS = ['created_at', 'updated_at'] as const;

/** Every tab, in the order `setup` adds them, with its columns. Tabs with an ID column also get created_at and updated_at. */
export const TABS = {
  Settings: ['key', 'value', 'public'],
  Categories: ['category_id', 'name', 'description', 'sort', 'active', ...STAMPS],
  Tags: ['tag_id', 'name', 'sort', 'active', ...STAMPS],
  // options_json holds { choices: string[] }; dormant legacy group arrays stay inactive (D-202).
  Goods: [
    'good_id', 'name', 'description', 'category_id', 'image_file_id', 'image_url', 'recipe_doc_id', 'recipe_url',
    'yield_qty', 'yield_unit', 'allergens', 'internal_notes', 'sellable', 'status', 'price_type', 'price',
    'unit_label', 'pieces_per_unit', 'min_qty', 'max_qty', 'qty_step', 'options_json', 'allow_inspiration_photos',
    'featured', 'available_dates', 'available_weekdays', 'stock_mode', 'stock', 'instant_invoice', 'sort',
    'tag_ids', 'show_ingredients', 'folder_id', 'photos_folder_id', 'kind', 'addon_ids', 'addon_included', 'allow_customer_notes', 'images_json',
    'recipe_method', 'recipe_notes', 'prep_minutes', 'bake_minutes', 'hand_to_customer', ...STAMPS,
  ],
  Faq: ['faq_id', 'question', 'answer', 'sort', 'active', ...STAMPS],
  BlogCategories: ['blog_category_id', 'name', 'slug', 'description', 'sort', 'cover_file_id', 'icons', 'heading_style', 'invitation', ...STAMPS],
  BlogAuthors: ['author_id', 'name', 'about', 'image_file_id', ...STAMPS],
  Posts: [
    'post_id', 'slug', 'title', 'excerpt', 'blog_category_id', 'status', 'body', 'cover_file_id', 'cover_alt',
    'published_at', 'disclosure', 'publish_at', 'recipe_json', 'no_ads', 'recipe_good_id', 'kind', 'show_in_menu', 'author_id', ...STAMPS,
  ],
  RecipeIngredients: ['good_id', 'line_no', 'ingredient', 'qty', 'unit', 'note'],
  BoxContents: ['box_id', 'line_no', 'good_id', 'qty'],
  FormQuestions: [
    'question_id', 'label', 'print_label', 'type', 'options', 'required', 'scope', 'scope_ids', 'sort', 'active', ...STAMPS,
  ],
  BlockedDates: ['date', 'reason'],
  Adjustments: [
    'adj_id', 'name', 'kind', 'mode', 'amount', 'taxable', 'coupon_code', 'active', 'auto_apply', ...STAMPS,
  ],
  Messages: ['message_id', 'good_id', 'good_name', 'name', 'email', 'phone', 'message', 'answered', 'archived', ...STAMPS],
  Gallery: ['gallery_id', 'good_id', 'image_file_id', 'sort', 'caption', ...STAMPS],
  Reviews: ['review_id', 'stars', 'name', 'review', 'shown', 'archived', ...STAMPS],
  Drops: ['drop_id', 'name', 'message', 'pickup_date', 'opens_on', 'closes_on', 'goods_json', 'ended', 'photo_file_id', 'accent_color', 'tint_color', 'exact_buttons_light', 'exact_buttons_dark', 'secondary_color', 'hero_icons', 'is_test', 'hide_farmstand', 'slug', 'pickup_from', 'pickup_until', 'own_pickup_instructions', 'pickup_instructions', 'delivery', 'delivery_fee', 'delivery_limit', 'delivery_from', 'delivery_until', ...STAMPS],
  Customers: ['customer_id', 'name', 'email', 'phone', 'notes_internal', 'first_order_date', ...STAMPS],
  Orders: [
    'order_id', 'order_number', 'status', 'source', 'customer_id', 'customer_name', 'customer_email', 'customer_phone',
    'due_date', 'due_time', 'fulfillment', 'address', 'answers_json', 'customer_notes', 'internal_notes',
    'photo_file_ids', 'subtotal', 'adjustments_json', 'total', 'deposit_required', 'amount_paid', 'balance_due',
    'invoice_token', 'invoice_sent_at', 'invoice_first_viewed_at', 'customer_marked_paid_at', 'paid_at',
    'completed_at', 'receipt_pdf_file_id', 'canceled_by_customer_at',
    'balance_reminded_at', 'pickup_reminded_at', 'drop_id', 'is_test',
    'payment_due_date', 'payment_reminded_at', 'payment_overdue_alerted_at', 'pickup_ready_sent_at',
    'delivery_fee', 'delivery_notes_accepted_at', 'thank_you_sent_at', ...STAMPS,
  ],
  OrderItems: [
    'order_id', 'line_no', 'good_id', 'good_name', 'variant', 'qty', 'unit_price', 'line_total', 'item_note',
    'due_date', 'order_status', 'addon_for',
  ],
  Payments: ['payment_id', 'order_id', 'date', 'amount', 'method', 'note', ...STAMPS],
  Sessions: ['token_hash', 'device_label', 'created_at', 'last_used_at', 'expires_at'],
  Log: ['ts', 'level', 'action', 'message'],
} as const satisfies Record<string, readonly string[]>;

export type TabName = keyof typeof TABS;
export const TAB_NAMES = Object.keys(TABS) as TabName[];

export interface DefaultSetting {
  key: string;
  value: string;
  /** Public settings reach the storefront; the rest stay in the Sheet. */
  public: boolean;
}

export interface SettingsContext {
  businessName: string;
  timezone: string;
  scriptVersion: string;
}

/** Settings rows `setup` adds when missing. Values are text, the way the Sheet stores them. */
export function defaultSettings({ businessName, timezone, scriptVersion }: SettingsContext): DefaultSetting[] {
  const pub = (key: string, value = ''): DefaultSetting => ({ key, value, public: true });
  const own = (key: string, value = ''): DefaultSetting => ({ key, value, public: false });
  return [
    pub('business_name', businessName),
    /** The small line above the storefront headline; blank shows the shop name there (D-145). */
    pub('hero_eyebrow'),
    /** The three faint icons in the arc behind the storefront hero, like apple,wheat,carrot; blank means those (SF-HEROICONS-01). */
    pub('hero_icons'),
    pub('tagline'),
    pub('hero_text'),
    pub('hero_show_lead_time', 'TRUE'),
    pub('hero_show_handoff', 'TRUE'),
    /** A map pin and the town, like Prescott Valley, AZ, in the hero's quick facts; off until the baker turns it on. */
    pub('hero_show_location', 'FALSE'),
    pub('hero_location'),
    /** The shop logo on the bottom edge of the hero's cover photo, and its shape (HERO-LOGO-01). */
    pub('hero_logo_on', 'FALSE'),
    pub('hero_logo_shape', 'circle'),
    /** The landing page's own headline, words and wide photo (LANDING-01); blank words show built-in ones. */
    pub('landing_title'),
    pub('landing_text'),
    pub('landing_photo_file_id'),
    pub('about_text'),
    pub('about_image_file_id'),
    /** A web address (https only) for a fuller story, shown as a button under Our story; blank hides it (BLOG-26). */
    pub('about_link_url'),
    pub('policies_text'),
    pub('cta_on', 'TRUE'),
    pub('cta_title'),
    pub('cta_text'),
    pub('cta_button'),
    /** The storefront's Customer reviews section and its Write a review button (SF-R10). */
    pub('reviews_on', 'TRUE'),
    /** The retired News banner (BANNER-02, D-157): kept so old Sheets need no migration; nothing reads or saves them. */
    pub('announcement_text'),
    pub('announcement_on', 'FALSE'),
    pub('announcement_from'),
    pub('announcement_until'),
    /** Visible sections (VIS-01): each storefront section's Show on storefront switch. Blank counts as on. */
    pub('section_upcoming_drop_on', 'TRUE'),
    /** Ended drop pages (SITE-02): on keeps an ended drop's page up with an ended note; off sends its link home. */
    pub('ended_drop_pages_on', 'TRUE'),
    pub('section_featured_on', 'TRUE'),
    pub('section_menu_on', 'TRUE'),
    pub('section_farmstand_on', 'TRUE'),
    pub('section_about_on', 'TRUE'),
    pub('section_gallery_on', 'TRUE'),
    pub('section_policies_on', 'TRUE'),
    pub('section_faq_on', 'TRUE'),
    pub('contact_email'),
    pub('contact_phone'),
    pub('social_links_json', '[]'),
    /** Small print in the storefront footer, like a cottage food license number or LLC name (BRAND-DETAILS-01). */
    pub('business_details'),
    pub('timezone', timezone),
    pub('currency', 'USD'),
    pub('logo_file_id'),
    /** A second logo just for the storefront header, like a wide wordmark, and which logo the header shows (SF-HEADER-01). */
    pub('header_logo_file_id'),
    pub('header_logo_2_file_id'),
    pub('header_logo', 'logo'),
    /** The header logo in dark mode; blank uses the light mode choice (SF-HEADER-02). */
    pub('header_logo_dark'),
    /** An SVG logo's outline, and the one color the header shows it in per mode; blank keeps its colors (SF-HEADER-03). */
    pub('logo_mask'),
    pub('header_logo_mask'),
    pub('header_logo_2_mask'),
    pub('header_logo_color'),
    pub('header_logo_color_dark'),
    /** The shop name beside the logo in the storefront header. */
    pub('header_name_on', 'TRUE'),
    pub('cover_file_id'),
    pub('accent_color', DEFAULT_ACCENT),
    /** A barely visible hue for the grays, chosen apart from the accent, or `none` (D-097). */
    pub('tint_color', DEFAULT_TINT),
    /** TRUE: buttons use the exact accent in that mode instead of the one adjusted for contrast (D-108). */
    pub('exact_buttons_light', 'FALSE'),
    pub('exact_buttons_dark', 'FALSE'),
    /** Storefront section labels and their icons; blank means none, so they stay the subtle text color. */
    pub('secondary_color'),
    /** Page lightness in light (90 to 100) and dark (10 to 25) mode, and card contrast (0 to 15); blank means standard (D-147). */
    pub('background_light'),
    pub('background_dark'),
    pub('card_contrast'),
    pub('paused', 'FALSE'),
    /** Off: outside a drop, customers send a Message to order instead of a request (DR-01, D-088). */
    pub('storefront_requests', 'FALSE'),
    pub('lead_time_days', '3'),
    pub('payment_policy_days', '3'),
    pub('max_orders_per_day', '5'),
    pub('booking_horizon_months', '3'),
    pub('deposit_mode', 'percent'),
    pub('deposit_value', '50'),
    pub('terms_text'),
    pub('terms_required', 'FALSE'),
    /** The baker's home (DELIVERY-01): only paid pickup customers get it or its instructions, never the storefront. */
    own('default_pickup_address'),
    own('pickup_instructions'),
    /** Delivery (DELIVERY-01): on or off, the area as `{ areas, holes }`, the fee in dollars, the limit and the notes. */
    pub('delivery_on', 'FALSE'),
    own('delivery_area_json'),
    own('delivery_fee'),
    own('delivery_limit'),
    own('delivery_notes_json', JSON.stringify(DEFAULT_DELIVERY_NOTES)),
    own('venmo_handle'),
    own('cashapp_cashtag'),
    own('paypal_handle'),
    own('zelle_contact'),
    own('payment_notes'),
    own('cash_note'),
    own('order_counter', '0'),
    own('notify_email_on', 'TRUE'),
    own('site_url'),
    own('reminder_balance_on', 'TRUE'),
    own('reminder_pickup_on', 'TRUE'),
    own('notify_sold_out_on', 'TRUE'),
    /** The thank-you email (DELIVERY-01): off until the baker has checked the words. */
    own('thank_you_on', 'FALSE'),
    own('thank_you_subject', DEFAULT_THANK_YOU.subject),
    own('thank_you_message', DEFAULT_THANK_YOU.message),
    /** Branded emails (EM-01): theme swatches for the header and button, the header style and a closing line. */
    own('email_header_color', 'soft'),
    own('email_button_color', 'accent'),
    own('email_header_style', 'band'),
    own('email_header_logo'),
    own('email_header_logo_height', String(EMAIL_LOGO_HEIGHT.default)),
    own('email_header_logo_align', 'left'),
    own('email_signoff', DEFAULT_EMAIL_SIGNOFF),
    own('email_background', 'page'),
    /** Drive folders (D-120). Older keys (drive_goods_photos_id, drive_recipes_id, ...) may remain in a Sheet, unused. */
    own('drive_root_id'),
    own('drive_goods_id'),
    own('drive_customer_photos_id'),
    own('drive_storefront_id'),
    own('drive_storefront_drops_id'),
    own('drive_storefront_gallery_id'),
    own('drive_receipts_id'),
    /** Blog post covers and photos (BLOG-05). */
    own('drive_blog_id'),
    /** The About the author section under blog posts (BLOG-14); blank uses the Our story text and photo. */
    own('blog_author_text'),
    own('blog_author_image_file_id'),
    /**
     * The blog front page's hero (BLOG-20): eyebrow, heading (blank reads as "From the farm"), words, photo, icons as
     * a comma list (blank is none) and up to two buttons as JSON `[{ label, destination, blogCategoryId, url }]`.
     */
    own('blog_home_eyebrow'),
    own('blog_home_heading'),
    own('blog_home_text'),
    own('blog_home_image_file_id'),
    own('blog_home_icons'),
    own('blog_home_buttons_json', '[]'),
    /** The blog front page hero's background (HOME-BG-01): `plain` or `accent`; anything else reads as plain. */
    own('blog_home_background', 'plain'),
    /** The blog front page's Featured story (BLOG-27): a post ID (blank is none) and its section's words. */
    own('blog_featured_post_id'),
    own('blog_featured_eyebrow', 'Start here'),
    own('blog_featured_heading', 'A good place to begin'),
    own('blog_featured_text'),
    /**
     * Google AdSense on blog posts (BLOG-23, D-251): the publisher ID (`ca-pub-` and 16 digits), the in-article ad
     * unit's ID (digits) and the Ads switch, off until Google approves the site.
     */
    own('blog_ads_publisher_id'),
    own('blog_ads_slot_id'),
    own('blog_ads_on', 'FALSE'),
    own('drive_backups_id'),
    own('backup_last_at'),
    /** Google Calendar sync (CAL-01): on or off, `bakedesk` (its own calendar) or `main`, the calendar's ID and the last sync. */
    own('calendar_on', 'FALSE'),
    own('calendar_target', 'bakedesk'),
    own('calendar_id'),
    own('calendar_synced_at'),
    /** Extra Google accounts that may sign in to admin, besides the account the shop script runs as (D-124). */
    own('admin_emails'),
    /** The secret code in the test link (TEST-01): it opens test mode on the storefront. Blank until the baker makes one. */
    own('test_link_code'),
    /**
     * The farmstand (FS-01, D-155): when it closes itself (an ISO time; blank is closed), the usual closing time, the
     * Where to find us line, its small photo and its goods as `[{ goodId, status, qty }]` in the baker's order.
     */
    own('farmstand_open_until'),
    own('farmstand_close_time', '18:00'),
    own('farmstand_location'),
    own('farmstand_photo_file_id'),
    own('farmstand_goods_json', '[]'),
    /** A closed notice (FS-NOTICE-01): when it ends (ISO; blank is none), its reason, icon and short message. */
    own('farmstand_notice_until'),
    own('farmstand_notice_reason'),
    own('farmstand_notice_icon'),
    own('farmstand_notice_message'),
    own('script_version', scriptVersion),
    own('schema_version', String(SCHEMA_VERSION)),
  ];
}

/**
 * Columns the shop script adds by itself the first time a save needs them, so reads work on a Sheet without them and
 * the baker doesn't have to run setup (RECIPE-LINK-01, DROP-PICKUP-01). Setup adds them too.
 */
export const SELF_ADDED_COLUMNS: Partial<Record<TabName, readonly string[]>> = {
  Goods: ['prep_minutes', 'bake_minutes', 'hand_to_customer'],
  Drops: [
    'pickup_from', 'pickup_until', 'own_pickup_instructions', 'pickup_instructions', 'delivery', 'delivery_fee', 'delivery_limit',
    'delivery_from', 'delivery_until',
  ],
  Orders: ['pickup_ready_sent_at', 'delivery_fee', 'delivery_notes_accepted_at', 'thank_you_sent_at'],
};

/** Columns in `wanted` that the tab's header row lacks, in `wanted` order. Header case and spacing must match. */
export const missingColumns = (existing: readonly string[], wanted: readonly string[]): string[] => {
  const have = new Set(existing.map((name) => name.trim()));
  return wanted.filter((name) => !have.has(name));
};
