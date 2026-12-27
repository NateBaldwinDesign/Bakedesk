/**
 * Photos waiting to upload (D-215): the photo shows at once, stays on this device, and goes to Drive through the
 * save list, after any earlier change such as saving a new good. It leaves the device only once Drive has it.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Image, type ImageProps } from '@mantine/core';
import { shrinkPhoto } from '../../components/photo';
import { readPhoto, writePhoto } from '../../storage';
import { photoKeyOf, saveQueue } from './saveQueue';

export interface WaitingPhotoChange {
  action: string;
  /** The payload without the photo; the save list adds it as `image` when it sends. */
  payload: Record<string, unknown>;
  label: string;
  items: string[];
}

function newPhotoKey(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `photo-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Shrinks the photo, keeps it on this device and adds its upload to the save list. Throws `PhotoError` for a bad file. */
export async function addWaitingPhoto(shopId: string, file: Blob, change: WaitingPhotoChange): Promise<void> {
  const image = await shrinkPhoto(file);
  const photoKey = newPhotoKey();
  await writePhoto(photoKey, image);
  saveQueue.add(shopId, { ...change, payload: { ...change.payload, photoKey } });
}

const keysFor = (changes: readonly { action: string; payload: unknown }[], action: string, matches: (payload: Record<string, unknown>) => boolean) =>
  changes.flatMap((change) => {
    const key = photoKeyOf(change.payload);
    return change.action === action && key && matches(change.payload as Record<string, unknown>) ? [key] : [];
  });

/**
 * The photos still waiting to upload for one item, oldest first. A photo that just uploaded stays listed until
 * `saved` (what the screen shows from the shop, such as the photo links) changes, so it doesn't blink out meanwhile.
 */
export function useWaitingPhotos(shopId: string, action: string, matches: (payload: Record<string, unknown>) => boolean, saved: string): string[] {
  const status = useSyncExternalStore(saveQueue.subscribe, () => saveQueue.status(shopId));
  const pending = keysFor(status.pending, action, matches);
  const failed = keysFor(status.failed, action, matches);
  const [seen, setSeen] = useState({ pending: [] as string[], uploaded: [] as string[], saved });
  let next = seen.saved === saved ? seen : { ...seen, uploaded: [], saved };
  if (pending.join() !== next.pending.join()) {
    const uploaded = next.pending.filter((key) => !pending.includes(key) && !failed.includes(key));
    next = { pending, uploaded: [...next.uploaded, ...uploaded], saved };
  }
  if (next !== seen) setSeen(next);
  return [...next.uploaded, ...pending];
}

/** Shows a photo kept on this device. */
export function WaitingPhoto({ photoKey, alt, ...props }: Omit<ImageProps, 'src'> & { photoKey: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void readPhoto(photoKey).then((image) => {
      if (current && image) setSrc(`data:image/jpeg;base64,${image}`);
    });
    return () => {
      current = false;
    };
  }, [photoKey]);
  return <Image src={src} alt={alt} {...props} />;
}
