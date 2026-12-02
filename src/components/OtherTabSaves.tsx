/** Reloads this tab's data when another tab of the shop saves something (D-114). Tiny, so every page can have it. */
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { subscribe } from '../storage';

/** Storage key the admin writes after each save; the value is when it happened. */
export const SHOP_CHANGED_KEY = 'shop-changed';

export function OtherTabSaves() {
  const client = useQueryClient();
  useEffect(() => subscribe(SHOP_CHANGED_KEY, () => void client.invalidateQueries()), [client]);
  return null;
}
