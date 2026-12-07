/**
 * What each admin action does to the shop's data, so the app knows when to reload screens after a save and when to
 * tell the baker the storefront is up to date (D-114). The shop script's own test checks this lists every admin action.
 * - `read`: only reads.
 * - `none`: changes nothing the app shows (sign-out, test messages).
 * - `change`: changes data the admin shows.
 * - `storefront`: also changes what customers see; the script clears its storefront copy before it answers.
 */
export type ActionKind = 'read' | 'none' | 'change' | 'storefront';

export const ADMIN_ACTION_KINDS: Readonly<Record<string, ActionKind>> = {
  'auth.session': 'read',
  'auth.logout': 'none',
  'auth.pairCreate': 'none',
  'auth.device': 'none',
  'setup.run': 'change',
  'settings.get': 'read',
  'settings.save': 'storefront',
  'settings.newTestLink': 'change',
  'settings.uploadLogo': 'storefront',
  'settings.removeLogo': 'storefront',
  'settings.uploadHeaderLogo': 'storefront',
  'settings.removeHeaderLogo': 'storefront',
  'settings.uploadHeaderLogo2': 'storefront',
  'settings.removeHeaderLogo2': 'storefront',
  'settings.uploadHero': 'storefront',
  'settings.removeHero': 'storefront',
  'settings.uploadAboutPhoto': 'storefront',
  'settings.removeAboutPhoto': 'storefront',
  'settings.uploadFarmstandPhoto': 'storefront',
  'settings.removeFarmstandPhoto': 'storefront',
  'farmstand.setOpen': 'storefront',
  'alerts.save': 'change',
  'alerts.test': 'none',
  'calendar.get': 'read',
  'calendar.save': 'change',
  'calendar.sync': 'change',
  'route.get': 'read',
  'emails.test': 'none',
  'backup.run': 'change',
  'categories.list': 'read',
  'categories.save': 'storefront',
  'categories.reorder': 'storefront',
  'tags.list': 'read',
  'tags.save': 'storefront',
  'tags.reorder': 'storefront',
  'faq.list': 'read',
  'faq.save': 'storefront',
  'faq.reorder': 'storefront',
  'drops.list': 'read',
  'drops.save': 'storefront',
  'drops.uploadPhoto': 'storefront',
  'drops.removePhoto': 'storefront',
  'messages.list': 'read',
  'messages.answer': 'change',
  'gallery.list': 'read',
  'gallery.add': 'storefront',
  'gallery.remove': 'storefront',
  'gallery.reorder': 'storefront',
  'reviews.list': 'read',
  'reviews.show': 'storefront',
  'reviews.delete': 'storefront',
  'adjustments.list': 'read',
  'adjustments.save': 'storefront',
  'blocked.list': 'read',
  'blocked.save': 'storefront',
  'goods.list': 'read',
  'goods.save': 'storefront',
  'goods.reorder': 'storefront',
  'goods.setFeatured': 'storefront',
  'goods.bulkUpdate': 'storefront',
  'goods.uploadImage': 'storefront',
  'goods.saveIngredients': 'storefront',
  'goods.saveBox': 'storefront',
  'goods.delete': 'storefront',
  'goods.createRecipeDoc': 'change',
  'goods.recipePreview': 'read',
  'schedule.get': 'read',
  'orders.list': 'read',
  'orders.get': 'read',
  'orders.editorData': 'read',
  'orders.save': 'change',
  'orders.addPayment': 'change',
  'orders.deletePayment': 'change',
  'orders.setStatus': 'change',
  'orders.sendInvoice': 'change',
  'orders.paymentNotReceived': 'change',
  'orders.markReminded': 'change',
  'orders.deleteTests': 'change',
  'reports.orders': 'read',
  'system.checkUpdate': 'read',
};

/** Unknown and public actions count as reads: they never trigger a reload. */
export const actionKind = (action: string): ActionKind =>
  Object.prototype.hasOwnProperty.call(ADMIN_ACTION_KINDS, action) ? (ADMIN_ACTION_KINDS[action] ?? 'read') : 'read';

/** True when the action changed data, so screens showing it should reload. */
export const changesData = (kind: ActionKind): boolean => kind === 'change' || kind === 'storefront';
