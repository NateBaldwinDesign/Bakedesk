/**
 * Follows the published menu copy in the baker's Firestore as it changes (FB-00b), so customers see the baker's saves
 * in a second or two. Firebase loads only here, and only after the page shows, so it never slows the first screen.
 * Costs one free read to connect and one per real change.
 */
import type { ZodType } from 'zod';
import { isFirebaseProjectId, readPublishedMenuValues } from '../logic/publishedMenu';

export type PublishedMenu<T> = { publishedAt: number; data: T };

/** Starts listening and returns a function that stops. `onFail` runs when the listener can't be used; callers fall back to checking. */
export function listenToPublishedMenu<T>(
  projectId: string,
  schema: ZodType<T>,
  onMenu: (menu: PublishedMenu<T>) => void,
  onFail: () => void,
): () => void {
  let stop = () => undefined as void;
  let stopped = false;
  if (!isFirebaseProjectId(projectId)) {
    onFail();
    return stop;
  }
  void (async () => {
    try {
      const [{ getApps, initializeApp }, { doc, getFirestore, onSnapshot }] = await Promise.all([
        import('firebase/app'),
        import('firebase/firestore'),
      ]);
      if (stopped) return;
      const name = `menu-${projectId}`;
      const app = getApps().find((one) => one.name === name) ?? initializeApp({ projectId }, name);
      stop = onSnapshot(
        doc(getFirestore(app), 'storefront', 'current'),
        (snapshot) => {
          // A copy from Firebase's memory, not the server, says nothing new.
          if (snapshot.metadata.fromCache) return;
          const menu = readPublishedMenuValues(snapshot.data());
          if (!menu) return;
          try {
            const data = schema.safeParse(JSON.parse(menu.dataJson));
            if (data.success) onMenu({ publishedAt: menu.publishedAt, data: data.data });
          } catch {
            // Broken text in the copy: keep what's showing.
          }
        },
        () => onFail(),
      );
    } catch {
      if (!stopped) onFail();
    }
  })();
  return () => {
    stopped = true;
    stop();
  };
}
