/**
 * Branded emails (EM-01): one builder for every email the shop sends, used by the shop script and by the admin's
 * preview on the Emails page, so the preview matches the real email. Colors come only from the shop theme's roles:
 * light colors inline, dark colors in a `prefers-color-scheme` block for email apps that support it (Apple Mail).
 * Fonts match the app (Caladea and Source Sans 3), falling back to Cambria/Georgia and the system sans-serif.
 */
import { addDays } from './availability';
import { HAND_OVER_NOTE } from './delivery';
import { mapsLink, type PickupPlace } from './pickupPlace';
import { DEFAULT_THANK_YOU, fillThankYou, firstName, orderItemsText } from './thankYouTemplate';
import { pickupTimePhrase, pickupTimeText, type PickupTimes } from './pickupTimes';
import { z } from 'zod';
import { hexColorSchema, type ModeRoles } from './contracts';
import { photoUrlFor } from './drive';
import { HEADER_LOGO_KEYS } from './headerLogo';
import { HEADER_LOGOS } from './storefrontContracts';
import { centsToDollars } from './sheetCells';

/* ---------- The baker's choices (Settings > Emails) ---------- */

export const EMAIL_HEADER_COLORS = ['soft', 'accent', 'neutral', 'contrast'] as const;
export type EmailHeaderColor = (typeof EMAIL_HEADER_COLORS)[number];
export const EMAIL_BUTTON_COLORS = ['accent', 'contrast'] as const;
export type EmailButtonColor = (typeof EMAIL_BUTTON_COLORS)[number];
export const EMAIL_HEADER_STYLES = ['band', 'plain'] as const;
export type EmailHeaderStyle = (typeof EMAIL_HEADER_STYLES)[number];
export const EMAIL_HEADER_LOGOS = ['', ...HEADER_LOGOS] as const;
export type EmailHeaderLogo = (typeof EMAIL_HEADER_LOGOS)[number];
export const EMAIL_LOGO_HEIGHT = { min: 32, max: 192, default: 96 } as const;
export const emailLogoHeightSchema = z.number().int().min(EMAIL_LOGO_HEIGHT.min).max(EMAIL_LOGO_HEIGHT.max);
export const EMAIL_LOGO_ALIGNS = ['left', 'center'] as const;
export type EmailLogoAlign = (typeof EMAIL_LOGO_ALIGNS)[number];
/** The page behind the card: a theme swatch, or the baker's own color as #RRGGBB. */
export const EMAIL_BACKGROUNDS = ['page', 'soft', 'accent'] as const;
export type EmailBackgroundSwatch = (typeof EMAIL_BACKGROUNDS)[number];
export type EmailBackground = EmailBackgroundSwatch | `#${string}`;
export const isEmailBackground = (value: string): value is EmailBackground =>
  (EMAIL_BACKGROUNDS as readonly string[]).includes(value) || hexColorSchema.safeParse(value).success;

export const DEFAULT_EMAIL_SIGNOFF = 'Thank you';
export const EMAIL_SIGNOFF_MAX = 80;

export interface EmailChoices {
  headerColor: EmailHeaderColor;
  buttonColor: EmailButtonColor;
  headerStyle: EmailHeaderStyle;
  headerLogo: EmailHeaderLogo;
  headerLogoHeight: number;
  headerLogoAlign: EmailLogoAlign;
  /** One closing line for customer emails. Blank means none. */
  signoff: string;
  background: EmailBackground;
}

const pick = <T extends string>(choices: readonly T[], value: string | undefined, fallback: T): T =>
  (choices as readonly string[]).includes((value ?? '').trim()) ? ((value ?? '').trim() as T) : fallback;

const readBackground = (value: string | undefined): EmailBackground => {
  const clean = (value ?? '').trim();
  return isEmailBackground(clean) ? clean : 'page';
};

/** The baker's email choices from Settings. A missing sign-off row means the default; a blank one means none. */
export function emailChoices(settings: Record<string, string | undefined>): EmailChoices {
  const height = emailLogoHeightSchema.safeParse(Number(settings.email_header_logo_height));
  return {
    headerColor: pick(EMAIL_HEADER_COLORS, settings.email_header_color, 'soft'),
    buttonColor: pick(EMAIL_BUTTON_COLORS, settings.email_button_color, 'accent'),
    headerStyle: pick(EMAIL_HEADER_STYLES, settings.email_header_style, 'band'),
    headerLogo: pick(EMAIL_HEADER_LOGOS, settings.email_header_logo, ''),
    headerLogoHeight: height.success ? height.data : EMAIL_LOGO_HEIGHT.default,
    headerLogoAlign: pick(EMAIL_LOGO_ALIGNS, settings.email_header_logo_align, 'left'),
    signoff: oneLine(settings.email_signoff ?? DEFAULT_EMAIL_SIGNOFF).slice(0, EMAIL_SIGNOFF_MAX),
    background: readBackground(settings.email_background),
  };
}

/* ---------- The look ---------- */

/** The colors an email uses in one color scheme. */
export interface EmailColors {
  page: string;
  card: string;
  text: string;
  subtle: string;
  heading: string;
  border: string;
  link: string;
  headerBg: string;
  headerText: string;
  buttonBg: string;
  buttonText: string;
}

export interface EmailLook {
  shopName: string;
  light: EmailColors;
  dark: EmailColors;
  headerStyle: EmailHeaderStyle;
  headerLogoUrl: string;
  headerLogoHeight: number;
  headerLogoAlign: EmailLogoAlign;
  signoff: string;
  logoUrl: string;
  contactEmail: string;
  contactPhone: string;
  socialLinks: { label: string; url: string }[];
  /** Replies go here when it's a real address. */
  replyTo: string;
  /** Set for a test order's emails (TEST-01): a note at the top and in the subject says it's only a test. */
  testOrder?: boolean;
}

export const TEST_ORDER_NOTE = 'Test order: this is only a test, nothing will be made or charged.';

/** The same look, marking emails as a test order's (TEST-01). */
export const testOrderLook = (look: EmailLook): EmailLook => ({ ...look, testOrder: true });

/** A header swatch's band and text. Every pair is one the theme already makes readable. */
function headerSwatch(roles: ModeRoles, color: EmailHeaderColor): [bg: string, text: string] {
  switch (color) {
    case 'soft':
      return [roles.accentTint, roles.accentText];
    case 'accent':
      return [roles.accent, roles.textOnAccent];
    case 'neutral':
      return [roles.raised, roles.textHeading ?? roles.text];
    case 'contrast':
      return [roles.text, roles.background];
  }
}

function buttonSwatch(roles: ModeRoles, color: EmailButtonColor): [bg: string, text: string] {
  switch (color) {
    case 'accent':
      return [roles.accent, roles.textOnAccent];
    case 'contrast':
      return [roles.text, roles.background];
  }
}

/** The custom color over the dark page, a fifth of the way, so dark mode stays dark but keeps its hue. */
function darkBlend(color: string, darkPage: string): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) => Math.round(channel(darkPage, i) * 0.8 + channel(color, i) * 0.2).toString(16).padStart(2, '0'))
    .join('')}`;
}

function pageColor(roles: ModeRoles, background: EmailBackground, mode: 'light' | 'dark'): string {
  switch (background) {
    case 'page':
      return roles.background;
    case 'soft':
      return roles.accentTint;
    case 'accent':
      return roles.accent;
    default:
      return mode === 'light' ? background : darkBlend(background, roles.background);
  }
}

function colorsFor(roles: ModeRoles, choices: EmailChoices, mode: 'light' | 'dark'): EmailColors {
  const [headerBg, headerText] = headerSwatch(roles, choices.headerColor);
  const [buttonBg, buttonText] = buttonSwatch(roles, choices.buttonColor);
  return {
    page: pageColor(roles, choices.background, mode),
    card: roles.raised,
    text: roles.text,
    subtle: roles.textSubtle,
    heading: roles.textHeading ?? roles.text,
    border: roles.border,
    link: roles.accentText,
    // The plain style has no band: the name sits on the card in the accent's text color.
    headerBg: choices.headerStyle === 'band' ? headerBg : roles.raised,
    headerText: choices.headerStyle === 'band' ? headerText : roles.accentText,
    buttonBg,
    buttonText,
  };
}

const emailAddress = z.string().trim().email().max(200);
const socialLink = z.object({ label: z.string().trim().min(1).max(40), url: z.string().trim().regex(/^https:\/\/[^\s"'<>]+$/) });

/** The baker's https social links; anything else is left out. */
function readSocialLinks(json: string | undefined): EmailLook['socialLinks'] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json || '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((item) => {
    const link = socialLink.safeParse(item);
    return link.success ? [link.data] : [];
  }).slice(0, 8);
}

/** Shown until the baker types a shop name (D-111). */
const FALLBACK_SHOP_NAME = 'Your shop';

/** Everything an email needs from the shop theme and Settings. */
export function emailLookFrom(theme: { light: ModeRoles; dark: ModeRoles }, settings: Record<string, string | undefined>): EmailLook {
  const choices = emailChoices(settings);
  const contact = emailAddress.safeParse(settings.contact_email ?? '');
  return {
    shopName: oneLine(settings.business_name ?? '') || FALLBACK_SHOP_NAME,
    light: colorsFor(theme.light, choices, 'light'),
    dark: colorsFor(theme.dark, choices, 'dark'),
    headerStyle: choices.headerStyle,
    headerLogoUrl: choices.headerLogo === '' ? '' : photoUrlFor(settings[HEADER_LOGO_KEYS[choices.headerLogo].file]),
    headerLogoHeight: choices.headerLogoHeight,
    headerLogoAlign: choices.headerLogoAlign,
    signoff: choices.signoff,
    logoUrl: photoUrlFor(settings.logo_file_id),
    contactEmail: contact.success ? contact.data : '',
    contactPhone: oneLine(settings.contact_phone ?? '').slice(0, 40),
    socialLinks: readSocialLinks(settings.social_links_json),
    replyTo: contact.success ? contact.data : '',
  };
}

/* ---------- Text helpers ---------- */

export const money = (cents: number) => `$${centsToDollars(cents)}`;
export const oneLine = (text: string) => text.replace(/[\r\n]+/g, ' ').trim();
const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Saturday, December 19" from YYYY-MM-DD. */
export function longDay(date: string): string {
  const day = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(day.getTime()) ? date : `${WEEKDAYS[day.getUTCDay()]}, ${MONTHS[day.getUTCMonth()]} ${day.getUTCDate()}`;
}

/** The storefront with its review form open (DELIVERY-01). */
export const reviewLink = (siteUrl: string) => `${siteUrl}#/?review=1`;

export const orderLink = (siteUrl: string, token: string) => `${siteUrl}#/i/${token}`;

/* ---------- The layout ---------- */

export interface Layout {
  /** Left out when blank. */
  greeting: string;
  /** A blank line starts a new paragraph. */
  intro: string;
  rows: [label: string, value: string][];
  button: string;
  /** The button shows only with a link. */
  link: string;
  /** The last line. Defaults to inviting a reply. */
  footer?: string;
  /** The private pickup address and instructions, for paid pickup orders only (DELIVERY-01). */
  pickup?: PickupPlace | undefined;
  /** One small, quiet link under the button (DELIVERY-01). */
  secondary?: { text: string; link: string } | undefined;
  /** The closing line under the button (customer emails). Left out when blank. */
  signoff?: string;
}

export interface EmailContent {
  subject: string;
  htmlBody: string;
  body: string;
}

const REPLY_FOOTER = 'Questions? Just reply to this email.';

const FONTS_LINK = 'https://fonts.googleapis.com/css2?family=Caladea:wght@700&family=Source+Sans+3:wght@400;600;700&display=swap';
const BODY_FONT = "'Source Sans 3','Source Sans Pro',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const HEADING_FONT = 'Caladea,Cambria,Georgia,serif';

/** Classes the dark block recolors. Inline styles carry the light colors, so email apps without `<style>` still look right. */
function darkStyles(c: EmailColors): string {
  const rule = (selector: string, body: string) => `${selector}{${body}}`;
  return [
    rule('.bd-page', `background-color:${c.page} !important`),
    rule('.bd-card', `background-color:${c.card} !important;border-color:${c.border} !important`),
    rule('.bd-text', `color:${c.text} !important`),
    rule('.bd-subtle', `color:${c.subtle} !important`),
    rule('.bd-heading', `color:${c.heading} !important`),
    rule('.bd-rule', `border-color:${c.border} !important`),
    rule('.bd-link', `color:${c.link} !important`),
    rule('.bd-header', `background-color:${c.headerBg} !important;color:${c.headerText} !important;border-color:${c.border} !important`),
    rule('.bd-button', `background-color:${c.buttonBg} !important;color:${c.buttonText} !important`),
  ].join('');
}

const telHref = (phone: string) => phone.replace(/[^\d+]/g, '');

function footerHtml(look: EmailLook, c: EmailColors, closing: string): string {
  const parts: string[] = [];
  if (look.logoUrl !== '') {
    parts.push(
      `<img src="${escapeHtml(look.logoUrl)}" alt="${escapeHtml(look.shopName)}" width="64" height="64" style="display:block;margin:0 auto 12px;width:64px;height:64px;object-fit:contain;border:0;border-radius:10px">`,
    );
  }
  parts.push(`<p class="bd-heading" style="margin:0 0 4px;font-family:${HEADING_FONT};font-size:19px;font-weight:700;color:${c.heading}">${escapeHtml(look.shopName)}</p>`);
  const contact = [
    ...(look.contactEmail ? [`<a class="bd-link" href="mailto:${escapeHtml(look.contactEmail)}" style="color:${c.link};text-decoration:none">${escapeHtml(look.contactEmail)}</a>`] : []),
    ...(look.contactPhone && telHref(look.contactPhone) !== ''
      ? [`<a class="bd-link" href="tel:${escapeHtml(telHref(look.contactPhone))}" style="color:${c.link};text-decoration:none">${escapeHtml(look.contactPhone)}</a>`]
      : []),
  ];
  if (contact.length > 0) parts.push(`<p class="bd-subtle" style="margin:0 0 4px;color:${c.subtle}">${contact.join(' &middot; ')}</p>`);
  if (look.socialLinks.length > 0) {
    const links = look.socialLinks.map(
      (link) => `<a class="bd-link" href="${escapeHtml(link.url)}" style="color:${c.link};text-decoration:none">${escapeHtml(link.label)}</a>`,
    );
    parts.push(`<p class="bd-subtle" style="margin:0 0 4px;color:${c.subtle}">${links.join(' &middot; ')}</p>`);
  }
  parts.push(`<p class="bd-subtle" style="margin:16px 0 0;color:${c.subtle}">${escapeHtml(closing)}</p>`);
  return parts.join('');
}

/** Text for HTML with single line breaks kept. */
const withBreaks = (paragraph: string) => escapeHtml(paragraph).replace(/\n/g, '<br>');

/** Where to pick up, under the details. The address opens in Maps. */
function pickupHtml(c: EmailColors, place: PickupPlace | undefined): string {
  if (!place) return '';
  const label = (words: string) => `<p class="bd-subtle" style="margin:0 0 4px;color:${c.subtle}">${words}</p>`;
  const link = mapsLink(place.address);
  return [
    ...(place.address
      ? [
          label('Pickup address'),
          `<p class="bd-text" style="margin:0 0 4px;color:${c.text};font-weight:600">${withBreaks(place.address)}</p>`,
          `<p style="margin:0 0 ${place.instructions ? 16 : 32}px"><a class="bd-link" href="${escapeHtml(link)}" style="color:${c.link}">Open in Maps</a></p>`,
        ]
      : []),
    ...(place.instructions ? [label('Pickup instructions'), `<p class="bd-text" style="margin:0 0 32px;color:${c.text}">${withBreaks(place.instructions)}</p>`] : []),
  ].join('');
}

const pickupLines = (place: PickupPlace | undefined): string[] =>
  place
    ? [
        ...(place.address ? [`Pickup address: ${oneLine(place.address)}`, `Open in Maps: ${mapsLink(place.address)}`, ''] : []),
        ...(place.instructions ? ['Pickup instructions:', place.instructions, ''] : []),
      ]
    : [];

const introParagraphs = (intro: string) => intro.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);

function html(look: EmailLook, layout: Layout): string {
  const c = look.light;
  const band = look.headerStyle === 'band';
  const rows = layout.rows
    .map(
      ([label, value]) =>
        `<tr><td class="bd-subtle bd-rule" style="padding:10px 12px 10px 0;border-bottom:1px solid ${c.border};color:${c.subtle};vertical-align:top">${escapeHtml(label)}</td>` +
        `<td class="bd-text bd-rule" style="padding:10px 0;border-bottom:1px solid ${c.border};color:${c.text};text-align:right;font-weight:600;vertical-align:top">${escapeHtml(value)}</td></tr>`,
    )
    .join('');
  const logoAlign = look.headerLogoUrl ? look.headerLogoAlign : 'left';
  const header = band
    ? `<td align="${logoAlign}" class="bd-pad bd-header" style="background-color:${c.headerBg};color:${c.headerText};padding:24px 32px;border-radius:14px 14px 0 0">`
    : `<td align="${logoAlign}" class="bd-pad bd-header" style="background-color:${c.headerBg};color:${c.headerText};padding:28px 32px 20px;border-bottom:1px solid ${c.border};border-radius:14px 14px 0 0">`;
  const heading = look.headerLogoUrl
    ? `<img src="${escapeHtml(look.headerLogoUrl)}" alt="${escapeHtml(look.shopName)}" height="${look.headerLogoHeight}" style="display:block;width:auto;max-width:100%;height:${look.headerLogoHeight}px;object-fit:contain;object-position:${logoAlign};margin:${logoAlign === 'center' ? '0 auto' : '0'};border:0;font-family:${HEADING_FONT};font-size:24px;font-weight:700;color:${c.headerText}">`
    : `<p style="margin:0;font-family:${HEADING_FONT};font-size:24px;line-height:1.2;font-weight:700">${escapeHtml(look.shopName)}</p>`;
  const button =
    layout.link === ''
      ? ''
      : `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 32px"><tr><td class="bd-button" style="background-color:${c.buttonBg};border-radius:10px">` +
        `<a class="bd-button" href="${escapeHtml(layout.link)}" style="display:inline-block;min-height:20px;padding:12px 24px;background-color:${c.buttonBg};color:${c.buttonText};border-radius:10px;font-weight:600;text-decoration:none;font-size:17px;line-height:20px">${escapeHtml(layout.button)}</a>` +
        '</td></tr></table>';
  const signoff = (layout.signoff ?? '').trim();
  return [
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">',
    `<link rel="stylesheet" href="${FONTS_LINK}">`,
    '<style>',
    ':root{color-scheme:light dark;supported-color-schemes:light dark}',
    'body{margin:0;padding:0;-webkit-text-size-adjust:100%}',
    '@media (max-width:480px){.bd-pad{padding-left:20px !important;padding-right:20px !important}.bd-outer{padding:12px 8px !important}}',
    `@media (prefers-color-scheme: dark){${darkStyles(look.dark)}}`,
    '</style></head>',
    `<body class="bd-page" style="margin:0;padding:0;background-color:${c.page}">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bd-page" style="background-color:${c.page}"><tr>`,
    `<td align="center" class="bd-outer" style="padding:32px 12px">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bd-card" style="max-width:560px;overflow-wrap:anywhere;word-break:break-word;background-color:${c.card};border:1px solid ${c.border};border-radius:14px;font-family:${BODY_FONT};font-size:17px;line-height:1.5;color:${c.text};text-align:left">`,
    `<tr>${header}`,
    `${heading}</td></tr>`,
    `<tr><td class="bd-pad bd-text" style="padding:32px 32px 0;color:${c.text}">`,
    look.testOrder === true
      ? `<p class="bd-rule" style="margin:0 0 24px;padding:12px;border:2px dashed ${c.border};font-weight:700">${escapeHtml(TEST_ORDER_NOTE)}</p>`
      : '',
    layout.greeting ? `<p style="margin:0 0 12px">${escapeHtml(layout.greeting)}</p>` : '',
    introParagraphs(layout.intro)
      .map((paragraph, i, all) => `<p style="margin:0 0 ${i === all.length - 1 ? 32 : 16}px">${withBreaks(paragraph)}</p>`)
      .join(''),
    rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 32px">${rows}</table>` : '',
    pickupHtml(c, layout.pickup),
    button,
    layout.secondary?.link
      ? `<p class="bd-subtle" style="margin:0 0 32px;font-size:15px;color:${c.subtle}"><a class="bd-link" href="${escapeHtml(layout.secondary.link)}" style="color:${c.link}">${escapeHtml(layout.secondary.text)}</a></p>`
      : '',
    signoff ? `<p style="margin:0 0 32px">${escapeHtml(signoff)}</p>` : '',
    '</td></tr>',
    `<tr><td align="center" class="bd-pad bd-rule" style="padding:32px;border-top:1px solid ${c.border};text-align:center;font-size:15px;line-height:1.45">`,
    footerHtml(look, c, layout.footer ?? REPLY_FOOTER),
    '</td></tr></table>',
    '</td></tr></table></body></html>',
  ].join('');
}

function text(look: EmailLook, layout: Layout): string {
  const signoff = (layout.signoff ?? '').trim();
  return [
    ...(look.testOrder === true ? [TEST_ORDER_NOTE, ''] : []),
    ...(layout.greeting ? [layout.greeting, ''] : []),
    introParagraphs(layout.intro).join('\n\n'),
    '',
    ...layout.rows.map(([label, value]) => `${label}: ${value}`),
    '',
    ...pickupLines(layout.pickup),
    ...(layout.link ? [`${layout.button}: ${layout.link}`, ''] : []),
    ...(layout.secondary?.link ? [`${layout.secondary.text} ${layout.secondary.link}`, ''] : []),
    ...(signoff ? [signoff, ''] : []),
    look.shopName,
    ...(look.contactEmail ? [look.contactEmail] : []),
    ...(look.contactPhone ? [look.contactPhone] : []),
    ...look.socialLinks.map((link) => `${link.label}: ${link.url}`),
    '',
    layout.footer ?? REPLY_FOOTER,
  ].join('\n');
}

/** Builds an email. Every subject starts with the shop name, so the inbox shows who it's from. */
export const build = (look: EmailLook, subject: string, layout: Layout): EmailContent => ({
  subject: oneLine(`${look.shopName}: ${look.testOrder === true ? 'Test order: ' : ''}${subject}`),
  htmlBody: html(look, layout),
  body: text(look, layout),
});

/* ---------- Customer emails (P5-T04, P6-T02) ---------- */

interface PaymentEmailPolicy {
  paymentDueDate?: string | null;
  paymentOverdue?: boolean;
}

function paymentPolicyText(facts: PaymentEmailPolicy): string {
  if (facts.paymentOverdue) return ' Payment is overdue. Please contact us before sending a new payment. Unpaid orders cannot be fulfilled.';
  return facts.paymentDueDate ? ` Payment must be received by ${longDay(facts.paymentDueDate)}. Unpaid orders will be canceled and cannot be fulfilled.` : '';
}

export function invoiceEmail(
  look: EmailLook,
  facts: { customerName: string; orderNumber: string; total: number; amountDue: number | null; dueDate: string | null; link: string } & PaymentEmailPolicy,
): EmailContent {
  const due = facts.amountDue !== null && facts.amountDue > 0;
  const payable = due && !facts.paymentOverdue;
  return build(look, `Invoice ${facts.orderNumber}`, {
    greeting: `Hi ${facts.customerName},`,
    intro: `Here’s your invoice for order ${facts.orderNumber}.${payable ? ' You can pay from your order page.' : ''}${due ? paymentPolicyText(facts) : ''}`,
    rows: [
      ...(facts.dueDate ? [['For', longDay(facts.dueDate)] as [string, string]] : []),
      ['Total', money(facts.total)],
      ...(due ? [[facts.paymentOverdue ? 'Still due' : 'Due now', money(facts.amountDue ?? 0)] as [string, string]] : []),
    ],
    button: payable ? 'View and pay' : 'View your order',
    link: facts.link,
    signoff: look.signoff,
  });
}

export function paymentEmail(
  look: EmailLook,
  facts: { customerName: string; orderNumber: string; amount: number; paid: number; balance: number | null; link: string; note?: string;
    /** When it's ready, once it's paid in full. */ dueDate?: string | null; delivery?: boolean; pickupPlace?: PickupPlace | undefined } & PickupTimes,
): EmailContent {
  const paidInFull = facts.balance === 0;
  const time = pickupTimeText(facts);
  return build(look, `Payment received ${facts.orderNumber}`, {
    greeting: `Hi ${facts.customerName},`,
    intro: `We got your payment of ${money(facts.amount)} for order ${facts.orderNumber}. Thank you!`,
    rows: [
      ...(paidInFull && facts.dueDate ? [['For', longDay(facts.dueDate)] as [string, string]] : []),
      ...(paidInFull && time ? [[timeLabel(facts.delivery === true), time] as [string, string]] : []),
      ['Paid so far', money(facts.paid)],
      paidInFull ? ['Balance', 'Paid in full'] : ['Balance due', facts.balance === null ? 'Not priced yet' : money(facts.balance)],
      ...(facts.note?.trim() ? [['Note from the baker', facts.note.trim()] as [string, string]] : []),
    ],
    pickup: paidInFull ? facts.pickupPlace : undefined,
    button: 'View your order and receipt',
    link: facts.link,
    signoff: look.signoff,
  });
}

/** After the baker edits an order whose invoice was sent (OR-04): what changed, then the new total and what's due. */
export function updatedInvoiceEmail(
  look: EmailLook,
  facts: { customerName: string; orderNumber: string; changes: [string, string][]; total: number; amountDue: number | null; link: string } & PaymentEmailPolicy,
): EmailContent {
  const due = facts.amountDue !== null && facts.amountDue > 0;
  return build(look, `Updated invoice ${facts.orderNumber}`, {
    greeting: `Hi ${facts.customerName},`,
    intro: `We updated your order ${facts.orderNumber}. Here’s what changed:${due ? paymentPolicyText(facts) : ''}`,
    rows: [
      ...facts.changes,
      ['New total', money(facts.total)],
      ...(due ? [[facts.paymentOverdue ? 'Still due' : 'Due now', money(facts.amountDue ?? 0)] as [string, string]] : []),
    ],
    button: due && !facts.paymentOverdue ? 'View and pay' : 'View your order',
    link: facts.link,
    signoff: look.signoff,
  });
}

/** Payment is offered immediately; only the baker's recorded payment confirms the order. */
export function requestReceivedEmail(
  look: EmailLook,
  facts: { customerName: string; orderNumber: string; dueDate: string; paymentDueDate?: string; items: { qty: number; text: string; addOn?: boolean }[]; total: number | null; link: string },
): EmailContent {
  const payable = facts.total !== null && facts.total > 0;
  const thanks = `Thank you for your order! We got order ${facts.orderNumber} and can’t wait to get it ready for you.`;
  const payBy = facts.paymentDueDate
    ? ` Please pay by ${longDay(facts.paymentDueDate)}. Unpaid orders will be canceled, and we won’t be able to fill them.`
    : '';
  const intro = payable
    ? `${thanks} To hold your spot, please pay the full amount${facts.link ? ' with the Pay now button below' : ''}.\n\nYour order is confirmed once we’ve checked your payment.${payBy}`
    : `${thanks} We’ll let you know the final price soon, and then you can pay.${payBy ? `\n\n${payBy.trim()}` : ''}`;
  return build(look, `Order received ${facts.orderNumber}`, {
    greeting: `Hi ${facts.customerName},`,
    intro,
    rows: [
      ['For', longDay(facts.dueDate)],
      // An add-on sits just under its good with a + so it reads as part of it (ADDON-01).
      ...facts.items.map((item): [string, string] => (item.addOn ? ['Add-on', `+ ${item.qty} × ${item.text}`] : ['Item', `${item.qty} × ${item.text}`])),
      ['Total', facts.total === null ? 'We’ll confirm the price' : money(facts.total)],
      ...(facts.paymentDueDate ? [['Payment due', longDay(facts.paymentDueDate)] as [string, string]] : []),
    ],
    button: payable ? 'Pay now' : 'View your order',
    link: facts.link,
    signoff: look.signoff,
  });
}

/** When the customer tapped "I sent payment" but it never arrived (OR-03). */
export function paymentNotReceivedEmail(
  look: EmailLook,
  facts: { customerName: string; orderNumber: string; amountDue: number | null; link: string } & PaymentEmailPolicy,
): EmailContent {
  const due = facts.amountDue !== null && facts.amountDue > 0;
  return build(look, `Payment not received yet ${facts.orderNumber}`, {
    greeting: `Hi ${facts.customerName},`,
    intro: `Thanks for letting us know you sent a payment for order ${facts.orderNumber}. It hasn’t arrived yet. Please check that it went through, or reply to this email if you think it did.${due ? paymentPolicyText(facts) : ''}`,
    rows: due ? [['Still due', money(facts.amountDue ?? 0)]] : [],
    button: facts.paymentOverdue ? 'View your order' : 'View and pay',
    link: facts.link,
    signoff: look.signoff,
  });
}

/** The private pickup place, or the note for a delivery that can't be left at the door (DELIVERY-01). */
interface HandOffFacts {
  pickupPlace?: PickupPlace | undefined;
  handOver?: boolean | undefined;
}

const withHandOver = (facts: HandOffFacts & { delivery: boolean }, words: string) =>
  facts.delivery && facts.handOver === true ? [words, HAND_OVER_NOTE].filter(Boolean).join('\n\n') : words;

const timeLabel = (delivery: boolean) => (delivery ? 'Delivery time' : 'Pickup time');

const reminderWords = (facts: { orderNumber: string; delivery: boolean } & PickupTimes, day: string) =>
  `Just a reminder: your order ${facts.orderNumber} will be ${facts.delivery ? 'coming to you' : 'ready for pickup'} ${day}${pickupTimePhrase(facts)}.`;

/** A reminder before the order date (P6-T02): the pickup or delivery tomorrow, the balance still owed, or both. */
export function reminderEmail(
  look: EmailLook,
  facts: { customerName: string; orderNumber: string; dueDate: string; paymentDueDate?: string | null; delivery: boolean; pickup: boolean; balance: number | null; link: string } & PickupTimes & HandOffFacts,
): EmailContent {
  const day = longDay(facts.dueDate);
  const time = facts.pickup ? pickupTimeText(facts) : '';
  const rows: [string, string][] = [['For', day], ...(time ? [[timeLabel(facts.delivery), time] as [string, string]] : []), ...(facts.balance === null ? [] : [['Balance due', money(facts.balance)] as [string, string]]),
    ...(facts.paymentDueDate && !facts.pickup ? [['Payment due', longDay(facts.paymentDueDate)] as [string, string]] : [])];
  const layout = {
    greeting: `Hi ${facts.customerName},`,
    rows,
    button: facts.balance === null ? 'View your order' : 'View and pay',
    link: facts.link,
    signoff: look.signoff,
  };
  if (facts.pickup) {
    return build(look, `Your order ${facts.orderNumber} is tomorrow`, {
      ...layout,
      intro: withHandOver(facts, reminderWords(facts, `tomorrow, ${day}`)),
      pickup: facts.pickupPlace,
    });
  }
  return build(look, `Payment due ${facts.orderNumber}`, {
    ...layout,
    intro: `Payment for order ${facts.orderNumber} must be received${facts.paymentDueDate ? ` by ${longDay(facts.paymentDueDate)}` : ''}. Unpaid orders will be canceled and cannot be fulfilled. If you already sent payment, please let us know through your order page so we can check it.`,
  });
}

/** The emails a baker can send to a drop's customers (DROP-PICKUP-01). `ready` also goes out by itself on pickup day. */
export const DROP_EMAIL_KINDS = ['reminder', 'ready', 'message'] as const;
export type DropEmailKind = (typeof DROP_EMAIL_KINDS)[number];

export interface DropEmailFacts extends PickupTimes, HandOffFacts {
  customerName: string;
  orderNumber: string;
  dueDate: string;
  /** Today in the shop, so the email says "today" or "tomorrow" only when that's true. */
  today: string;
  delivery: boolean;
  /** The baker's own words for this one send, or blank. Automatic emails never have any (K10). */
  message: string;
  link: string;
}

function dayWords(dueDate: string, today: string): { subject: string; sentence: string } {
  const day = longDay(dueDate);
  if (dueDate === today) return { subject: 'today', sentence: `today, ${day}` };
  if (dueDate === addDays(today, 1)) return { subject: 'tomorrow', sentence: `tomorrow, ${day}` };
  return { subject: `on ${day}`, sentence: `on ${day}` };
}

/** A pickup email for one drop order: its date and time come from the order and its drop, then the baker's message. */
export function dropOrderEmail(look: EmailLook, kind: DropEmailKind, facts: DropEmailFacts): EmailContent {
  const day = dayWords(facts.dueDate, facts.today);
  const time = pickupTimeText(facts);
  const send = (subject: string, words: string) =>
    build(look, subject, {
      greeting: `Hi ${facts.customerName},`,
      intro: [withHandOver(facts, words), facts.message.trim()].filter(Boolean).join('\n\n'),
      rows: [['For', longDay(facts.dueDate)], ...(time ? [[timeLabel(facts.delivery), time] as [string, string]] : [])],
      pickup: facts.pickupPlace,
      button: 'View your order',
      link: facts.link,
      signoff: look.signoff,
    });
  switch (kind) {
    case 'reminder':
      return send(`Your order ${facts.orderNumber} is ${day.subject}`, reminderWords(facts, day.sentence));
    case 'ready':
      return facts.delivery
        ? send(`Your order ${facts.orderNumber} is ready`, `Your order ${facts.orderNumber} is ready. We’ll bring it to you ${day.sentence}${pickupTimePhrase(facts)}.`)
        : send(`Your order ${facts.orderNumber} is ready for pickup`, `Your order ${facts.orderNumber} is ready. Please pick it up ${day.sentence}${pickupTimePhrase(facts)}.`);
    case 'message':
      return send(`About your order ${facts.orderNumber}`, '');
  }
}

/**
 * The thank-you after a completed order (DELIVERY-01), in the baker's own words. Leaving a review is the main button;
 * the tip is one quiet line. Either is left out when its link is blank.
 */
export function thankYouEmail(
  look: EmailLook,
  words: { subject: string; message: string },
  facts: { customerName: string; items: readonly string[]; reviewLink: string; tipLink: string },
): EmailContent {
  const fill = { customerFirstName: firstName(facts.customerName), orderItems: orderItemsText(facts.items), shopName: look.shopName };
  return build(look, fillThankYou(words.subject, fill), {
    greeting: '',
    intro: fillThankYou(words.message, fill),
    rows: [],
    button: 'Leave a review',
    link: facts.reviewLink,
    secondary: facts.tipLink ? { text: 'Particularly love what you got? Send your baker a tip.', link: facts.tipLink } : undefined,
    signoff: look.signoff,
  });
}

/** The thank-you's saved words, or the original ones for a blank. */
export const thankYouWords = (settings: Record<string, string | undefined>) => ({
  subject: (settings.thank_you_subject ?? '').trim() || DEFAULT_THANK_YOU.subject,
  message: (settings.thank_you_message ?? '').trim() || DEFAULT_THANK_YOU.message,
});

/* ---------- Samples for the Emails page preview and the test email ---------- */

export type EmailSample = 'invoice' | 'alert' | 'thankYou';

const SAMPLE_LINK = '#';

/** A sample email. The link defaults to `#`, which goes nowhere in the preview. */
export function previewEmail(look: EmailLook, sample: EmailSample, link = SAMPLE_LINK, words: { subject: string; message: string } = DEFAULT_THANK_YOU): EmailContent {
  switch (sample) {
    case 'invoice':
      return invoiceEmail(look, { customerName: 'Sam Rivera', orderNumber: '2026-0006', total: 4200, amountDue: 4200, dueDate: '2026-12-19', paymentDueDate: '2026-12-16', link });
    case 'thankYou':
      return thankYouEmail(look, words, { customerName: 'Sam Rivera', items: ['Sourdough loaf', 'Cinnamon rolls'], reviewLink: link, tipLink: link });
    case 'alert':
      return build(look, 'New order request 2026-0006 for Saturday, December 19', {
        greeting: '',
        intro: 'Sam Rivera sent a new order request.',
        rows: [
          ['For', 'Saturday, December 19'],
          ['Item', '2 × Sourdough loaf'],
          ['Estimate', money(4200)],
        ],
        button: 'Open the order',
        link,
        footer: 'You get this because alerts are on in BakeDesk, More, Alerts.',
      });
  }
}
