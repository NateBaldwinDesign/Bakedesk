/** Opening and closing the farmstand with one tap (FS-02). */
import { useEffect, useState } from 'react';
import type { SettingsData } from '../../logic/contracts';
import { clockLabel, closeTimeOf, isFarmstandOpen, openUntilFor } from '../../logic/farmstand';
import { showInstantSaved } from '../../components/savedToast';
import { settingsKey, useShopSettings } from '../settings/settingsApi';
import { patch, useInstantSave } from '../sync/useInstantSave';

/** The longest wait a browser timer allows. */
const LONGEST_TIMER = 2_147_483_647;

export interface FarmstandOpenState {
  /** False until Settings have loaded. */
  ready: boolean;
  open: boolean;
  /** When it closes itself, like 6:00 PM, in the shop's time zone; blank when closed. */
  closesAt: string;
  /** False when the baker turned off the farmstand on the storefront. */
  shown: boolean;
  setOpen: (open: boolean) => void;
}

/** Whether the farmstand is open now, and a way to open or close it that saves in the background. */
export function useFarmstandOpen(shopId: string): FarmstandOpenState {
  const settings = useShopSettings(shopId).data?.settings;
  const save = useInstantSave(shopId);
  const openUntil = settings?.farmstand_open_until ?? '';
  const timezone = settings?.timezone ?? '';
  const [now, setNow] = useState(() => new Date());
  const open = isFarmstandOpen(openUntil, now);

  // Show Closed the moment it closes itself, without a reload.
  useEffect(() => {
    if (!open) return undefined;
    const wait = Math.min(Date.parse(openUntil) - Date.now() + 500, LONGEST_TIMER);
    const timer = setTimeout(() => setNow(new Date()), Math.max(wait, 0));
    return () => clearTimeout(timer);
  }, [open, openUntil]);

  const setOpen = (next: boolean) => {
    const at = new Date();
    const until = next ? openUntilFor(at, closeTimeOf(settings?.farmstand_close_time), timezone).toISOString() : '';
    setNow(at);
    void save({
      action: 'farmstand.setOpen',
      payload: { open: next },
      label: next ? 'Open the farmstand' : 'Close the farmstand',
      items: ['settings:farmstand_open_until'],
      patches: [
        patch<SettingsData>(settingsKey(shopId), (old) => ({ ...old, settings: { ...old.settings, farmstand_open_until: until } })),
      ],
    });
    showInstantSaved(next ? 'Farmstand open' : 'Farmstand closed');
  };

  return {
    ready: settings !== undefined,
    open,
    closesAt: open ? clockLabel(openUntil, timezone || undefined) : '',
    shown: (settings?.section_farmstand_on ?? '').trim().toUpperCase() !== 'FALSE',
    setOpen,
  };
}
