/**
 * Runs the shop script's own read handlers on this device, against Firestore's copy of the tabs (FB-05, D-169).
 * The handlers are the very same code the script runs, so the answers match. Anything only the script can do
 * (writes, Drive, Gmail, Calendar, Maps, sign-in records) throws `ScriptOnly`, and the app asks the script instead.
 */
import type { ShopEnv } from '../../../apps-script/src/Env';
import { firestoreTabs, type DocStore } from '../../../apps-script/src/FirestoreTabs';
import { listAdjustments, listBlocked, listCategories, listFaq, listTags } from '../../../apps-script/src/SetupData';
import { listDrops } from '../../../apps-script/src/Drops';
import { listMessages } from '../../../apps-script/src/Messages';
import { listGallery } from '../../../apps-script/src/Gallery';
import { listReviews } from '../../../apps-script/src/Reviews';
import { listGoods } from '../../../apps-script/src/Goods';
import { getSchedule } from '../../../apps-script/src/Schedule';
import { getOrder, listOrders } from '../../../apps-script/src/Orders';
import { getEditorData } from '../../../apps-script/src/OrderEditor';
import { reportOrders } from '../../../apps-script/src/Reports';
import { SHOP_DATA_PATH } from '../../logic/publishedMenu';
import { TABS } from '../../logic/schema';
import { ScriptOnly } from './scriptOnly';

export { ScriptOnly };

const scriptOnly = (): never => {
  throw new ScriptOnly();
};

type LocalHandler = (payload: unknown, env: ShopEnv) => unknown;

/** The reads this device can answer itself. Must match `LOCAL_READ_ACTIONS` in localGate.ts (tested). */
export const LOCAL_HANDLERS: Readonly<Record<string, LocalHandler>> = {
  'categories.list': (_payload, env) => listCategories(env),
  'tags.list': (_payload, env) => listTags(env),
  'faq.list': (_payload, env) => listFaq(env),
  'drops.list': (_payload, env) => listDrops(env),
  'messages.list': (_payload, env) => listMessages(env),
  'gallery.list': (_payload, env) => listGallery(env),
  'reviews.list': (_payload, env) => listReviews(env),
  'adjustments.list': (_payload, env) => listAdjustments(env),
  'blocked.list': (_payload, env) => listBlocked(env),
  'goods.list': (_payload, env) => listGoods(env),
  'schedule.get': (payload, env) => getSchedule(payload, env),
  'orders.list': (payload, env) => listOrders(payload, env),
  'orders.get': (payload, env) => getOrder(payload, env),
  'orders.editorData': (payload, env) => getEditorData(payload, env),
  'reports.orders': (payload, env) => reportOrders(payload, env),
};

/** Rows a tab should read from instead of its pages (the order and payment records, FB-08); null to use the pages. */
export type RowsFor = (tab: string) => Record<string, string>[] | null;

/** Firestore's tabs, with some tabs' rows coming from `rowsFor` instead. Read-only, like the pages. */
function deviceTabs(store: DocStore, rowsFor: RowsFor | undefined): ShopEnv['tabs'] {
  const pages = firestoreTabs(store, SHOP_DATA_PATH);
  if (!rowsFor) return pages;
  const knownHeaders = (tab: string): string[] => [...(TABS[tab as keyof typeof TABS] ?? [])];
  const headers = (tab: string): string[] => {
    try {
      return pages.headers(tab) ?? knownHeaders(tab);
    } catch {
      return knownHeaders(tab);
    }
  };
  return {
    ...pages,
    headers: (tab) => (rowsFor(tab) ? headers(tab) : pages.headers(tab)),
    readRows: (tab) => {
      const rows = rowsFor(tab);
      if (!rows) return pages.readRows(tab);
      // Like a Sheet row, every column is there, empty when the record doesn't have it.
      const blank = Object.fromEntries(headers(tab).map((header) => [header, '']));
      return rows.map((row) => ({ ...blank, ...row }));
    },
  };
}

/** A read-only shop on this device: Firestore's tabs, the shop's clock, and nothing else. */
export function browserEnv(store: DocStore, now: () => Date, rowsFor?: RowsFor): ShopEnv {
  return {
    setupComplete: scriptOnly,
    now,
    ownerEmail: scriptOnly,
    googleClientId: scriptOnly,
    fetchTokenInfo: scriptOnly,
    randomBytes: (count) => [...crypto.getRandomValues(new Uint8Array(count))],
    sha256Hex: scriptOnly,
    withLock: (work) => work(),
    sessions: { read: scriptOnly, write: scriptOnly },
    timezone: scriptOnly,
    markSetupComplete: scriptOnly,
    tabs: deviceTabs(store, rowsFor),
    cache: { get: () => null, put: () => undefined, remove: () => undefined },
    drive: {
      folderUsable: scriptOnly,
      createFolder: scriptOnly,
      renameFolder: scriptOnly,
      saveImage: scriptOnly,
      fileUsable: scriptOnly,
      fileInFolder: scriptOnly,
      ownedByMe: scriptOnly,
      copyFile: scriptOnly,
      createDoc: scriptOnly,
      replaceDoc: scriptOnly,
      exportHtml: scriptOnly,
      createSheet: scriptOnly,
      listFiles: scriptOnly,
      trash: scriptOnly,
    },
    mail: { remainingQuota: scriptOnly, send: scriptOnly },
    calendar: { mainId: scriptOnly, create: scriptOnly, usable: scriptOnly, listEvents: scriptOnly, addEvent: scriptOnly, removeEvent: scriptOnly },
    maps: { bestOrder: scriptOnly },
    lookupAddress: scriptOnly,
    logError: () => undefined,
    firestore: () => null,
    startSiteDeploy: scriptOnly,
  };
}

/** The handler's answer as plain JSON, exactly as it would arrive from the script. */
export function runLocalRead(action: string, payload: unknown, env: ShopEnv): unknown {
  const handler = Object.prototype.hasOwnProperty.call(LOCAL_HANDLERS, action) ? LOCAL_HANDLERS[action] : undefined;
  if (!handler) throw new ScriptOnly();
  const sent: unknown = payload === undefined ? undefined : JSON.parse(JSON.stringify(payload));
  const answer = handler(sent, env);
  return answer === undefined ? undefined : JSON.parse(JSON.stringify(answer));
}
