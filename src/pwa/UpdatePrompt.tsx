import { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { BakeryLoader } from '../components/BakeryLoader';
import { checkForUpdate, rememberRegistration, watchInstalls } from './updateCheck';

const HOUR_MS = 60 * 60 * 1000;
/** If a new version takes longer than this to download, the cover lifts and the old rules apply. */
export const COVER_LIMIT_MS = 15_000;

/**
 * Loads a new version by itself, when it can't lose anything (D-055): straight away if nothing has been
 * typed on this screen, otherwise when the app goes to the background or the person moves to another screen.
 * It looks for a new version whenever the app comes back to the front and every hour, because the Home Screen
 * app on iPhone often wakes up without reloading (D-057). While a new version downloads, a full-screen loader
 * covers the app, so nobody starts an edit that the reload would wipe (D-172).
 */
export function UpdatePrompt({ screen }: { screen: string }) {
  const typed = useRef(false);
  const [downloading, setDownloading] = useState(false);
  // Only cover the app when nothing typed could be lost, and only while the page is open.
  const setCovered = (next: boolean) => setDownloading(next && !typed.current && document.visibilityState === 'visible');
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, registration) => {
      rememberRegistration(registration);
      if (registration) watchInstalls(registration, setCovered);
    },
  });

  useEffect(() => {
    if (!downloading) return undefined;
    const timer = window.setTimeout(() => setDownloading(false), COVER_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, [downloading]);

  useEffect(() => {
    const check = () => void checkForUpdate();
    const onShow = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onShow);
    const timer = window.setInterval(check, HOUR_MS);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const onInput = () => {
      typed.current = true;
    };
    document.addEventListener('input', onInput, true);
    return () => document.removeEventListener('input', onInput, true);
  }, []);

  // A new screen has nothing typed yet, so a waiting version loads when the person moves on.
  useEffect(() => {
    typed.current = false;
  }, [screen]);

  useEffect(() => {
    if (!needRefresh) return;
    const reload = () => void updateServiceWorker(true);
    if (!typed.current || document.visibilityState === 'hidden') {
      reload();
      return;
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') reload();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [needRefresh, updateServiceWorker, screen]);

  return downloading ? <BakeryLoader fullScreen label="Getting the newest version…" /> : null;
}
