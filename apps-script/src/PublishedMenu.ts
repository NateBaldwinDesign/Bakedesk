/** The published storefront copy in the baker's Firestore (STORE-FAST-01). No Google services here. */
import { publishedMenuBody } from '../../src/logic/publishedMenu';

/** Firestore documents hold up to 1 MiB; stay well under it. */
export const MAX_PUBLISHED_CHARS = 900_000;

export type PublishPlan = { kind: 'write'; hash: string; body: string } | { kind: 'unchanged' } | { kind: 'too-big' };

/** What to send Firestore for this menu. `lastHash` is the fingerprint of the copy written last, so an unchanged menu costs no write. */
export function planPublish(dataJson: string, lastHash: string | null, sha256Hex: (text: string) => string, now: Date): PublishPlan {
  if (dataJson.length > MAX_PUBLISHED_CHARS) return { kind: 'too-big' };
  const hash = sha256Hex(dataJson);
  return hash === lastHash ? { kind: 'unchanged' } : { kind: 'write', hash, body: publishedMenuBody(dataJson, now) };
}

/** What one Firestore call answered, for the `checkFirestore` test the owner runs in the editor. */
export interface FirestoreAnswer {
  status: number;
  text: string;
}

const short = (answer: FirestoreAnswer) => `${answer.status} ${answer.text.replace(/\s+/g, ' ').slice(0, 200)}`;
const passed = (answer: FirestoreAnswer | null) => answer !== null && answer.status >= 200 && answer.status < 300;

/** The plain-English result of the Firestore test (spike STORE-FAST-01). `withProject` is the retry with the project header. */
export function firestoreCheckReport(
  projectId: string | null,
  write: FirestoreAnswer | null,
  withProject: FirestoreAnswer | null,
  publicRead: FirestoreAnswer | null,
): string {
  if (!projectId) {
    return 'Firestore test: no project ID. In Apps Script, open Project Settings > Script properties and add FIREBASE_PROJECT_ID with your Firebase project ID, then run checkFirestore again.';
  }
  const lines = [`Firestore test for project ${projectId}.`];
  const wrote = passed(write) ? 'yes' : passed(withProject) ? 'yes, with the project header' : 'NO';
  lines.push(`Script can write the menu copy: ${wrote}.`);
  if (write && !passed(write)) lines.push(`  First try: ${short(write)}`);
  if (withProject && !passed(withProject)) lines.push(`  With project header: ${short(withProject)}`);
  lines.push(`Anyone can read the menu copy: ${passed(publicRead) ? 'yes' : 'NO'}.`);
  if (publicRead && !passed(publicRead)) lines.push(`  Read: ${short(publicRead)}`);
  return lines.join('\n');
}
