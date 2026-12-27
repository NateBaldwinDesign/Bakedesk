/**
 * The fast copy of each customer's order page in the baker's Firestore (FB-07). The script writes `invoices/{token}`;
 * anyone holding the order link may read that one document, the same as asking the script with the link.
 */
import { INVOICE_TOKEN } from './invoiceContracts';
import { isFirebaseProjectId } from './publishedMenu';

export const INVOICE_COPIES = 'invoices';

/** The copy's path below the database root. Throws on anything that isn't an order link code. */
export function invoiceCopyPath(token: string): string {
  if (!INVOICE_TOKEN.test(token)) throw new Error('Not an order link code.');
  return `${INVOICE_COPIES}/${token}`;
}

/** The Firestore REST address of one copy. Throws on an invalid project ID or link code, so no other address is ever called. */
export function invoiceCopyUrl(projectId: string, token: string): string {
  if (!isFirebaseProjectId(projectId)) throw new Error('Not a Firebase project ID.');
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${invoiceCopyPath(token)}`;
}
