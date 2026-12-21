/** Opening and closing the farmstand with one tap (FS-02). */
import { useEffect, useState } from 'react';
import type { SettingsData } from '../../logic/contracts';
import {
  clockLabel,
  closeTimeOf,
  dateIn,
  endOfDayIn,
  isFarmstandOpen,
  noticeIconFor,
  NOTICE_REASONS,
  openUntilFor,
  type FarmstandNotice,
  type NoticeIcon,
  type NoticeReason,
} from '../../logic/farmstand';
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

const NO_NOTICE = {
  farmstand_notice_until: '',
  farmstand_notice_reason: '',
  farmstand_notice_icon: '',
  farmstand_notice_message: '',
};
const NOTICE_ITEMS = Object.keys(NO_NOTICE).map((key) => `settings:${key}`);

/** The shop's time zone, or this device's when it isn't set. */
const zoneOf = (timezone: string | undefined) => (timezone ?? '').trim() || Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The closed notice saved in Settings while it is still running at `now`, or null. */
export function noticeFromSettings(settings: Record<string, string> | undefined, now: Date): FarmstandNotice | null {
  const until = settings?.farmstand_notice_until ?? '';
  const reason = (settings?.farmstand_notice_reason ?? '').trim();
  if (!isFarmstandOpen(until, now) || !(NOTICE_REASONS as readonly string[]).includes(reason)) return null;
  const known = reason as NoticeReason;
  return { reason: known, icon: noticeIconFor(known, settings?.farmstand_notice_icon ?? ''), message: settings?.farmstand_notice_message ?? '', until };
}

export interface NoticeInput {
  reason: NoticeReason;
  icon: NoticeIcon;
  message: string;
  /** The last day it's closed, YYYY-MM-DD in the shop's time zone. */
  through: string;
}

export interface FarmstandNoticeState {
  notice: FarmstandNotice | null;
  /** The shop's date today, YYYY-MM-DD. */
  today: string;
  /** The running notice's last day, or today. */
  through: string;
  timezone: string;
  setNotice: (input: NoticeInput) => void;
  endNotice: () => void;
}

/** The closed notice for weather or an event (FS-NOTICE-01), saving in the background like Open and Close. */
export function useFarmstandNotice(shopId: string): FarmstandNoticeState {
  const settings = useShopSettings(shopId).data?.settings;
  const save = useInstantSave(shopId);
  const timezone = zoneOf(settings?.timezone);
  const [now, setNow] = useState(() => new Date());
  const notice = noticeFromSettings(settings, now);

  // Show it ended the moment it ends itself, without a reload.
  const runningUntil = notice?.until ?? '';
  useEffect(() => {
    if (!runningUntil) return undefined;
    const wait = Math.min(Date.parse(runningUntil) - now.getTime() + 500, LONGEST_TIMER);
    const timer = setTimeout(() => setNow(new Date()), Math.max(wait, 0));
    return () => clearTimeout(timer);
  }, [runningUntil, now]);

  const send = (payload: object, values: Record<string, string>, label: string, toast: string) => {
    setNow(new Date());
    void save({
      action: 'farmstand.setNotice',
      payload,
      label,
      items: ['settings:farmstand_open_until', ...NOTICE_ITEMS],
      patches: [patch<SettingsData>(settingsKey(shopId), (old) => ({ ...old, settings: { ...old.settings, ...values } }))],
    });
    showInstantSaved(toast);
  };

  return {
    notice,
    today: dateIn(now, timezone),
    through: notice ? dateIn(new Date(Date.parse(notice.until)), timezone) : dateIn(now, timezone),
    timezone,
    setNotice: (input) => {
      const icon = noticeIconFor(input.reason, input.icon);
      const message = input.message.trim().replace(/\s+/g, ' ');
      send(
        { reason: input.reason, icon, message, through: input.through },
        {
          farmstand_open_until: '',
          farmstand_notice_until: endOfDayIn(input.through, timezone).toISOString(),
          farmstand_notice_reason: input.reason,
          farmstand_notice_icon: icon,
          farmstand_notice_message: message,
        },
        'Close the farmstand for a notice',
        'Closed notice saved',
      );
    },
    endNotice: () => send({ end: true }, NO_NOTICE, 'End the closed notice', 'Closed notice ended'),
  };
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
      items: ['settings:farmstand_open_until', ...NOTICE_ITEMS],
      patches: [
        patch<SettingsData>(settingsKey(shopId), (old) => ({
          ...old,
          settings: { ...old.settings, farmstand_open_until: until, ...(next ? NO_NOTICE : {}) },
        })),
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
