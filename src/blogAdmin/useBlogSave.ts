/**
 * A blog admin save that belongs to the app, not the screen (SAVE-APP-01). It keeps going when the baker moves to
 * another screen: the header says "Saving…" until it's done, the saved toast still shows, and if it fails after they
 * left, a toast says what didn't save. `onSuccess` gets `here`, false once the screen has closed, so a screen only
 * updates its own form (or moves to the new post) while it's still open.
 */
import { useEffect, useRef } from 'react';
import { useIsMutating, useMutation } from '@tanstack/react-query';
import { notifications } from '@mantine/notifications';
import { STATUS_COLOR } from '../theme/shopTheme';
import { blogErrorText, blogSaveKey } from './blogAdminApi';

export function useBlogSave<TData, TVars>({
  shopId,
  scope,
  what,
  failed,
  mutationFn,
  onSuccess,
}: {
  shopId: string;
  /** Names this save, such as `['post', postId]`, so a screen opened again can tell its save is still going. */
  scope: readonly string[];
  /** What didn't save, for the toast after the baker left, like "Holiday cookies". */
  what?: (vars: TVars) => string;
  /** That toast's whole title, when "Couldn’t save …" doesn't fit, like "Couldn’t delete 3 posts" (BLOG-BULK-01). */
  failed?: (vars: TVars) => string;
  mutationFn: (vars: TVars) => Promise<TData>;
  onSuccess?: (data: TData, vars: TVars, here: boolean) => void;
}) {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const mutationKey = [...blogSaveKey(shopId), ...scope];
  const save = useMutation({
    mutationKey,
    mutationFn,
    onSuccess: (data, vars) => onSuccess?.(data, vars, here.current),
    onError: (error, vars) => {
      // On the screen, its own alert explains; once it's closed, this is the only way the baker hears.
      if (here.current) return;
      notifications.show({ color: STATUS_COLOR.error, title: failed?.(vars) ?? `Couldn’t save ${what?.(vars) ?? 'your changes'}`, message: blogErrorText(error), autoClose: false, withCloseButton: true });
    },
  });
  // Opened again while the same save is still going: show it as saving.
  const elsewhere = useIsMutating({ mutationKey }) > 0 && !save.isPending;
  return { ...save, saving: save.isPending || elsewhere };
}
