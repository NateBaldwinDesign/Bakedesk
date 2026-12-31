/**
 * The shop script's request handling, with no Google services (those live in Google.ts).
 * Every reply is an API envelope (plan Section 6), because Apps Script cannot set HTTP status codes.
 */
import { z } from 'zod';
import { saveAlerts, testAlert } from './Alerts';
import { CALENDAR_ACTIONS, getCalendar, saveCalendar, syncCalendar, syncCalendarQuietly } from './Calendar';
import { checkDelivery, findAddress } from './Delivery';
import { getRoute } from './Route';
import { apiRequestSchema, type ApiResponse, type ErrorCode, type PingData } from '../../src/logic/contracts';
import { linkDevice, unlinkDevice } from './Devices';
import { createPairCode, login, logout, redeemPairCode, requireSession, type SessionRecord } from './Auth';
import { ShopError, type ShopEnv } from './Env';
import { addGoodImage, removeGoodImage, reorderGoodImages, uploadGoodImage } from './GoodPhotos';
import { bulkUpdateGoods, listGoods, reorderGoods, saveGood, setGoodFeatured } from './Goods';
import { createRecipeDoc, recipePreview, renameIngredient, saveIngredients, saveRecipeText } from './Recipes';
import { saveBox } from './Boxes';
import { deleteGood } from './DeleteGood';
import { getEditorData, saveOrder } from './OrderEditor';
import { getOrder, listOrders } from './Orders';
import { addPayment, deletePayment, paymentNotReceived, sendInvoice, setStatus } from './Payments';
import { reportOrders } from './Reports';
import { getSchedule } from './Schedule';
import { emailDropCustomers, listDropRecipients } from './DropEmails';
import { listDrops, removeDropPhoto, saveDrop, uploadDropPhoto } from './Drops';
import { deleteDrop } from './DeleteDrop';
import { answerMessage, archiveMessage, deleteMessage, listMessages, sendMessage } from './Messages';
import { addGalleryPhoto, listGallery, removeGalleryPhoto, reorderGallery } from './Gallery';
import { archiveReview, deleteReview, listReviews, showReview, submitReview } from './Reviews';
import { testEmail } from './Notify';
import { runSetup } from './Setup';
import { ensureBlogTabs, ensureOurStoryPage, listBlog, removePostCover, saveBlogAds, saveBlogAuthor, saveBlogHome,
  saveBlogCategory, savePost, updateBlogSite, uploadPostCover, uploadPostPhoto, withRecipeSiteUpdate, withShopSiteUpdate } from './Blog';
import { bulkUpdatePosts, deletePosts } from './BlogBulk';
import { deleteBlogAuthor, saveBlogAuthorProfile } from './BlogAuthors';
import { listRecipeGoods } from './BlogRecipes';
import { setFarmstandNotice, setFarmstandOpen } from './Farmstand';
import { getSettings, pingShopName, saveSettings } from './Settings';
import {
  removeAboutPhoto,
  removeFarmstandPhoto,
  removeHeaderLogo,
  removeHeaderLogo2,
  removeHero,
  removeLandingPhoto,
  removeLogo,
  uploadAboutPhoto,
  uploadFarmstandPhoto,
  uploadHeaderLogo,
  uploadHeaderLogo2,
  uploadHero,
  uploadLandingPhoto,
  uploadLogo,
} from './ShopPhotos';
import {
  checkUpdate,
  listAdjustments,
  listBlocked,
  listCategories,
  listTags,
  listFaq,
  reorderFaq,
  saveAdjustment,
  saveBlocked,
  saveCategory,
  saveTag,
  reorderCategories,
  reorderTags,
  saveFaq,
} from './SetupData';
import { submitOrder } from './OrderSubmit';
import { getStorefront } from './Storefront';
import { storefrontGetPayload } from '../../src/logic/storefrontContracts';
import { deleteTestOrders, newTestLink } from './TestMode';
import { cancelOrder, getInvoice, markSent, refreshInvoiceCopy } from './Invoice';
import { runBackup } from './Backups';
import { markReminded } from './Reminders';
import { checkConflict } from './Conflicts';

export { ShopError, type ShopEnv };

/** Bump with every script change; the app compares it with MIN_SCRIPT_VERSION. */
export const SCRIPT_VERSION = '0.132.0';

type Handler = (payload: unknown, env: ShopEnv) => unknown;
type AdminHandler = (payload: unknown, env: ShopEnv, session: SessionRecord) => unknown;

/** Blog actions first add the blog's tabs if the shop set up before the blog arrived. */
const withBlogTabs = (handler: Handler): Handler => (payload, env) => {
  ensureBlogTabs(env);
  return handler(payload, env);
};

/**
 * Actions anyone may call without signing in (plan Section 6). The two sign-in actions are here because
 * they create the session; each checks its own proof (a Google ID token or a pairing code).
 */
const PUBLIC_ACTIONS: Record<string, Handler> = {
  ping: (_payload, env): PingData => ({
    scriptVersion: SCRIPT_VERSION,
    shopName: pingShopName(env),
    setupComplete: env.setupComplete(),
  }),
  'auth.login': login,
  'auth.pairRedeem': redeemPairCode,
  'storefront.get': (payload, env) => getStorefront(env, storefrontGetPayload.parse(payload ?? {}).testCode),
  'order.submit': submitOrder,
  'delivery.check': checkDelivery,
  'message.send': sendMessage,
  'review.submit': submitReview,
  'invoice.get': getInvoice,
  'invoice.markSent': markSent,
  'invoice.cancel': cancelOrder,
};

const changedOrder = z.object({ orderId: z.string().min(1) });

/** Runs a change to one order, then refreshes the customer's order page copy. The ID is in the reply or the payload. */
const withFreshCopy =
  <T>(change: (payload: unknown, env: ShopEnv) => T) =>
  (payload: unknown, env: ShopEnv): T => {
    const reply = change(payload, env);
    const id = changedOrder.safeParse(reply).data ?? changedOrder.safeParse(payload).data;
    if (id) refreshInvoiceCopy(env, id.orderId);
    return reply;
  };

/** Actions that need a valid session token; the token is checked before the handler runs. */
const ADMIN_ACTIONS: Record<string, AdminHandler> = {
  'auth.session': (_payload, _env, session) => ({ expiresAt: session.expiresAt }),
  'auth.logout': (_payload, env, session) => {
    const answer = logout(session, env);
    unlinkDevice(env, session);
    return answer;
  },
  'auth.device': linkDevice,
  'auth.pairCreate': (_payload, env) => createPairCode(env),
  'setup.run': (_payload, env) => runSetup(env, SCRIPT_VERSION),
  'settings.get': (_payload, env) => getSettings(env),
  'settings.save': (payload, env) => withShopSiteUpdate(env, () => saveSettings(payload, env)),
  'settings.newTestLink': (payload, env) => newTestLink(payload, env),
  'settings.uploadLogo': (payload, env) => withShopSiteUpdate(env, () => uploadLogo(payload, env)),
  'settings.removeLogo': (payload, env) => withShopSiteUpdate(env, () => removeLogo(payload, env)),
  'settings.uploadHeaderLogo': (payload, env) => withShopSiteUpdate(env, () => uploadHeaderLogo(payload, env)),
  'settings.removeHeaderLogo': (payload, env) => withShopSiteUpdate(env, () => removeHeaderLogo(payload, env)),
  'settings.uploadHeaderLogo2': (payload, env) => withShopSiteUpdate(env, () => uploadHeaderLogo2(payload, env)),
  'settings.removeHeaderLogo2': (payload, env) => withShopSiteUpdate(env, () => removeHeaderLogo2(payload, env)),
  'settings.uploadHero': (payload, env) => withShopSiteUpdate(env, () => uploadHero(payload, env)),
  'settings.removeHero': (payload, env) => withShopSiteUpdate(env, () => removeHero(payload, env)),
  'settings.uploadAboutPhoto': (payload, env) => withShopSiteUpdate(env, () => uploadAboutPhoto(payload, env)),
  'settings.removeAboutPhoto': (payload, env) => withShopSiteUpdate(env, () => removeAboutPhoto(payload, env)),
  'settings.uploadLandingPhoto': (payload, env) => uploadLandingPhoto(payload, env),
  'settings.removeLandingPhoto': (payload, env) => removeLandingPhoto(payload, env),
  'settings.uploadFarmstandPhoto': (payload, env) => uploadFarmstandPhoto(payload, env),
  'settings.removeFarmstandPhoto': (payload, env) => removeFarmstandPhoto(payload, env),
  'farmstand.setOpen': (payload, env) => setFarmstandOpen(payload, env),
  'farmstand.setNotice': (payload, env) => setFarmstandNotice(payload, env),
  'alerts.save': (payload, env) => saveAlerts(payload, env),
  'alerts.test': (payload, env) => testAlert(payload, env),
  'calendar.get': (_payload, env) => getCalendar(env),
  'calendar.save': (payload, env) => saveCalendar(payload, env),
  'calendar.sync': (_payload, env) => syncCalendar(env),
  'delivery.findAddress': findAddress,
  'route.get': (payload, env) => getRoute(payload, env),
  'emails.test': (_payload, env) => testEmail(env),
  'backup.run': (_payload, env) => runBackup(env),
  'categories.list': (_payload, env) => listCategories(env),
  'categories.save': (payload, env) => saveCategory(payload, env),
  'categories.reorder': (payload, env) => reorderCategories(payload, env),
  'tags.list': (_payload, env) => listTags(env),
  'tags.save': (payload, env) => saveTag(payload, env),
  'tags.reorder': (payload, env) => reorderTags(payload, env),
  'faq.list': (_payload, env) => listFaq(env),
  'faq.save': (payload, env) => saveFaq(payload, env),
  'blog.list': withBlogTabs((_payload, env) => {
    ensureOurStoryPage(env);
    return listBlog(env);
  }),
  'blog.savePost': withBlogTabs((payload, env) => savePost(payload, env)),
  'blog.bulkUpdatePosts': withBlogTabs((payload, env) => bulkUpdatePosts(payload, env)),
  'blog.deletePosts': withBlogTabs((payload, env) => deletePosts(payload, env)),
  'blog.saveCategory': withBlogTabs((payload, env) => saveBlogCategory(payload, env)),
  'blog.saveAuthor': withBlogTabs((payload, env) => saveBlogAuthor(payload, env)),
  'blog.saveAuthorProfile': withBlogTabs((payload, env) => saveBlogAuthorProfile(payload, env)),
  'blog.deleteAuthor': withBlogTabs((payload, env) => deleteBlogAuthor(payload, env)),
  'blog.saveHome': withBlogTabs((payload, env) => saveBlogHome(payload, env)),
  'blog.saveAds': withBlogTabs((payload, env) => saveBlogAds(payload, env)),
  'blog.uploadCover': withBlogTabs((payload, env) => uploadPostCover(payload, env)),
  'blog.removeCover': withBlogTabs((payload, env) => removePostCover(payload, env)),
  'blog.uploadPhoto': withBlogTabs((payload, env) => uploadPostPhoto(payload, env)),
  'blog.updateSite': withBlogTabs((_payload, env) => updateBlogSite(env)),
  'blog.recipeGoods': withBlogTabs((_payload, env) => listRecipeGoods(env)),
  'drops.list': (_payload, env) => listDrops(env),
  'drops.save': (payload, env) => saveDrop(payload, env),
  'drops.uploadPhoto': (payload, env) => uploadDropPhoto(payload, env),
  'drops.removePhoto': (payload, env) => removeDropPhoto(payload, env),
  'drops.delete': (payload, env) => deleteDrop(payload, env),
  'drops.recipients': (payload, env) => listDropRecipients(payload, env),
  'drops.emailCustomers': (payload, env) => emailDropCustomers(payload, env),
  'messages.list': (_payload, env) => listMessages(env),
  'messages.answer': (payload, env) => answerMessage(payload, env),
  'messages.archive': (payload, env) => archiveMessage(payload, env),
  'messages.delete': (payload, env) => deleteMessage(payload, env),
  'gallery.list': (_payload, env) => listGallery(env),
  'gallery.add': (payload, env) => addGalleryPhoto(payload, env),
  'gallery.remove': (payload, env) => removeGalleryPhoto(payload, env),
  'gallery.reorder': (payload, env) => reorderGallery(payload, env),
  'reviews.list': (_payload, env) => listReviews(env),
  'reviews.show': (payload, env) => showReview(payload, env),
  'reviews.archive': (payload, env) => archiveReview(payload, env),
  'reviews.delete': (payload, env) => deleteReview(payload, env),
  'faq.reorder': (payload, env) => reorderFaq(payload, env),
  'adjustments.list': (_payload, env) => listAdjustments(env),
  'adjustments.save': (payload, env) => saveAdjustment(payload, env),
  'blocked.list': (_payload, env) => listBlocked(env),
  'blocked.save': (payload, env) => saveBlocked(payload, env),
  'goods.list': (_payload, env) => listGoods(env),
  'goods.save': (payload, env) => withRecipeSiteUpdate(env, () => saveGood(payload, env)),
  'goods.reorder': (payload, env) => reorderGoods(payload, env),
  'goods.setFeatured': (payload, env) => setGoodFeatured(payload, env),
  'goods.bulkUpdate': (payload, env) => withRecipeSiteUpdate(env, () => bulkUpdateGoods(payload, env)),
  'goods.uploadImage': (payload, env) => withRecipeSiteUpdate(env, () => uploadGoodImage(payload, env)),
  'goods.addImage': (payload, env) => withRecipeSiteUpdate(env, () => addGoodImage(payload, env)),
  'goods.removeImage': (payload, env) => withRecipeSiteUpdate(env, () => removeGoodImage(payload, env)),
  'goods.reorderImages': (payload, env) => withRecipeSiteUpdate(env, () => reorderGoodImages(payload, env)),
  'goods.saveIngredients': (payload, env) => withRecipeSiteUpdate(env, () => saveIngredients(payload, env)),
  'goods.renameIngredient': (payload, env) => withRecipeSiteUpdate(env, () => renameIngredient(payload, env)),
  'goods.saveBox': (payload, env) => saveBox(payload, env),
  'goods.delete': (payload, env) => withRecipeSiteUpdate(env, () => deleteGood(payload, env)),
  'goods.createRecipeDoc': (payload, env) => createRecipeDoc(payload, env),
  'goods.recipePreview': (payload, env) => recipePreview(payload, env),
  'goods.saveRecipeText': (payload, env) => withRecipeSiteUpdate(env, () => saveRecipeText(payload, env)),
  'schedule.get': (payload, env) => getSchedule(payload, env),
  'orders.list': (payload, env) => listOrders(payload, env),
  'orders.get': (payload, env) => getOrder(payload, env),
  'orders.editorData': (payload, env) => getEditorData(payload, env),
  'orders.save': withFreshCopy(saveOrder),
  'orders.addPayment': withFreshCopy(addPayment),
  'orders.deletePayment': withFreshCopy(deletePayment),
  'orders.setStatus': withFreshCopy(setStatus),
  'orders.sendInvoice': withFreshCopy(sendInvoice),
  'orders.paymentNotReceived': withFreshCopy(paymentNotReceived),
  'orders.markReminded': (payload, env) => markReminded(payload, env),
  'orders.deleteTests': (payload, env) => deleteTestOrders(payload, env),
  'reports.orders': (payload, env) => reportOrders(payload, env),
  'system.checkUpdate': (_payload, env) => checkUpdate(env, SCRIPT_VERSION),
  'emails.today': (_payload, env) => ({ left: Math.max(0, Math.floor(env.mail.remainingQuota())) }),
};

export const PUBLIC_ACTION_NAMES = Object.keys(PUBLIC_ACTIONS);
export const ADMIN_ACTION_NAMES = Object.keys(ADMIN_ACTIONS);

const own = <T>(table: Record<string, T>, key: string): T | undefined =>
  Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;

const fail = (code: ErrorCode, message: string): ApiResponse => ({
  ok: false,
  error: { code, message },
  version: SCRIPT_VERSION,
});

/** A GET may only run `ping`, as a health check from a browser address bar. */
export function handleGet(action: string | undefined, env: ShopEnv): ApiResponse {
  if (action !== 'ping') return fail('BAD_REQUEST', 'Only ping works from a web address. The app sends everything else.');
  return handleRequest(JSON.stringify({ action }), env);
}

/** Runs one request body and always returns an envelope, never throws. */
export function handleRequest(body: string, env: ShopEnv): ApiResponse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return fail('BAD_REQUEST', 'The request was not valid JSON.');
  }
  const request = apiRequestSchema.safeParse(parsed);
  if (!request.success) return fail('BAD_REQUEST', 'The request needs an action.');

  const { action, payload, token, seenAt } = request.data;
  const publicHandler = own(PUBLIC_ACTIONS, action);
  const adminHandler = own(ADMIN_ACTIONS, action);
  if (!publicHandler && !adminHandler) {
    return fail('NOT_FOUND', 'This shop does not know that action. The shop script may be out of date.');
  }

  try {
    let data: unknown;
    if (publicHandler) data = publicHandler(payload, env);
    else if (adminHandler) {
      const session = requireSession(token, env);
      checkConflict(action, payload, seenAt, env);
      data = adminHandler(payload, env, session);
    }
    if (CALENDAR_ACTIONS.has(action)) syncCalendarQuietly(env, action);
    return { ok: true, data, version: SCRIPT_VERSION, serverTime: env.now().toISOString() };
  } catch (error) {
    if (error instanceof ShopError) return fail(error.code, error.message);
    return unexpected(action, error, env);
  }
}

const REFERENCE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** The details stay in the owner's log; the caller only gets a reference to find them. */
function unexpected(action: string, error: unknown, env: ShopEnv): ApiResponse {
  let reference = '';
  try {
    reference = env
      .randomBytes(6)
      .map((byte) => REFERENCE_LETTERS[byte % REFERENCE_LETTERS.length])
      .join('');
    const detail = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error);
    env.logError(`${reference} ${action}: ${detail}`);
  } catch {
    // Logging must never stop the reply.
  }
  return fail(
    'SERVER',
    `The shop script hit an unexpected problem${reference ? ` (reference ${reference})` : ''}. ` +
      'The shop owner can see what happened by running showProblems in Apps Script.',
  );
}
