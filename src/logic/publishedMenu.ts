/**
 * The published copy of the storefront in the baker's own Firestore database (STORE-FAST-01).
 * Shared by the site (reads it) and the shop script (writes it). Only this one document is public.
 */

/** Firebase project IDs: 6–30 lowercase letters, digits or hyphens, starting with a letter, not ending with a hyphen. */
const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

export const isFirebaseProjectId = (value: string) => PROJECT_ID.test(value);

/** A Firebase Web API key: public by design (it only names the project), but checked so it can't change a URL (FB-04). */
export const isFirebaseApiKey = (value: string) => /^AIza[0-9A-Za-z_-]{35}$/.test(value);

/** Where the shop's tabs live in its own Firebase project (FB-03, D-167). The project itself is the shop's, so one fixed path is enough. */
export const SHOP_DATA_PATH = 'shops/main';

/** The Firestore database name for REST calls. Throws on an invalid project ID. */
export function firestoreDatabase(projectId: string): string {
  if (!isFirebaseProjectId(projectId)) throw new Error('Not a Firebase project ID.');
  return `projects/${projectId}/databases/(default)`;
}

/** The Firestore REST address of the published menu. Throws on an invalid project ID, so no other server is ever called. */
export function publishedMenuUrl(projectId: string): string {
  if (!isFirebaseProjectId(projectId)) throw new Error('Not a Firebase project ID.');
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/storefront/current`;
}

/** Firestore holds one document per shop copy; the menu is stored as JSON text so Firestore's own types never get in the way. */
export function publishedMenuBody(dataJson: string, publishedAt: Date): string {
  return JSON.stringify({ fields: { data: { stringValue: dataJson }, publishedAt: { stringValue: publishedAt.toISOString() } } });
}

/** Reads a Firestore answer back into the menu's JSON text and when it was published, or null when it isn't one. */
export function readPublishedMenu(raw: unknown): { publishedAt: number; dataJson: string } | null {
  if (typeof raw !== 'object' || raw === null || !('fields' in raw)) return null;
  const fields = raw.fields;
  if (typeof fields !== 'object' || fields === null) return null;
  const text = (field: unknown) =>
    typeof field === 'object' && field !== null && 'stringValue' in field && typeof field.stringValue === 'string'
      ? field.stringValue
      : null;
  return readPublishedMenuValues({
    data: text('data' in fields ? fields.data : null),
    publishedAt: text('publishedAt' in fields ? fields.publishedAt : null),
  });
}

/** The same, from the plain values a live listener gets: `{ data, publishedAt }` (FB-00b). */
export function readPublishedMenuValues(values: unknown): { publishedAt: number; dataJson: string } | null {
  if (typeof values !== 'object' || values === null) return null;
  const dataJson = 'data' in values && typeof values.data === 'string' ? values.data : null;
  const at = 'publishedAt' in values && typeof values.publishedAt === 'string' ? values.publishedAt : '';
  const publishedAt = Date.parse(at);
  return dataJson !== null && !Number.isNaN(publishedAt) ? { publishedAt, dataJson } : null;
}
