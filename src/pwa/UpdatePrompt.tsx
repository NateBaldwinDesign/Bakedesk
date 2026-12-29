import { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { BakeryLoader } from '../components/BakeryLoader';
import { keepWholeAppOffline } from './keepAppFiles';
import { checkForUpdate, reloadApp, rememberRegistration, watchInstalls } from './updateCheck';

const CHECK_INTERVAL_MS = 60_000;
/** If a new version takes longer than this to download, the cover lifts and the old rules apply. */
export const COVER_LIMIT_MS = 15_000;

const isAdminScreen = (screen: string) => screen === '/admin' || screen.startsWith('/admin/');

/**
 * In the admin, loads a new version by itself, when it can't lose anything (D-055): straight away if nothing has
 * been typed on this screen, otherwise when the app goes to the background or the person moves to another screen.
 * It checks on startup, resume, reconnect and every minute while visible, because the Home Screen
 * app on iPhone often wakes up without reloading (D-057). While a new version downloads, a full-screen loader
 * covers the app, so nobody starts an edit that the reload would wipe (D-172).
 * Customer pages never cover or reload for a new version: every fresh visit loads the newest one (PERF-01, D-243).
 */
export function UpdatePrompt({ screen }: { screen: string }) {
  const admin = isAdminScreen(screen);
  const adminRef = useRef(admin);
  const typed = useRef(false);
  const reloading = useRef(false);
  const stopWatching = useRef<(() => void) | undefined>(undefined);
  const [readyToReload, setReadyToReload] = useState(false);
  const [downloading, setDownloading] = useState(false);
  // Only cover the app when nothing typed could be lost, and only while the page is open.
  const setCovered = (next: boolean) =>
    setDownloading(next && adminRef.current && !typed.current && document.visibilityState === 'visible');
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedReload: () => setReadyToReload(true),
    onRegisteredSW: (_url, registration) => {
      rememberRegistration(registration);
      if (registration) {
        stopWatching.current = watchInstalls(registration, setCovered);
        if (document.visibilityState === 'visible') void checkForUpdate();
      }
    },
  });

  useEffect(() => () => {
    stopWatching.current?.();
    rememberRegistration(undefined);
  }, []);

  useEffect(() => {
    if (!downloading) return undefined;
    const timer = window.setTimeout(() => setDownloading(false), COVER_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, [downloading]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') void checkForUpdate();
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    const timer = window.setInterval(check, CHECK_INTERVAL_MS);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const workers = navigator.serviceWorker;
    let previous = workers.controller;
    const onControllerChange = () => {
      const next = workers.controller;
      // Another tab can activate the update before this tab receives the plugin's waiting event.
      if (previous && next && next !== previous) setReadyToReload(true);
      previous = next;
    };
    workers.addEventListener('controllerchange', onControllerChange);
    window.addEventListener('pageshow', onControllerChange);
    document.addEventListener('visibilitychange', onControllerChange);
    return () => {
      workers.removeEventListener('controllerchange', onControllerChange);
      window.removeEventListener('pageshow', onControllerChange);
      document.removeEventListener('visibilitychange', onControllerChange);
    };
  }, []);

  useEffect(() => {
    const onInput = () => {
      typed.current = true;
    };
    document.addEventListener('input', onInput, true);
    return () => document.removeEventListener('input', onInput, true);
  }, []);

  useEffect(() => {
    adminRef.current = admin;
    if (admin) keepWholeAppOffline();
  }, [admin]);

  // A new screen has nothing typed yet, so a waiting version loads when the person moves on.
  useEffect(() => {
    typed.current = false;
  }, [screen]);

  useEffect(() => {
    if (!admin || (!needRefresh && !readyToReload)) return;
    const reload = () => {
      if (readyToReload) {
        if (reloading.current) return;
        reloading.current = true;
        reloadApp();
      } else {
        void updateServiceWorker(true);
      }
    };
    if (!typed.current || document.visibilityState === 'hidden') {
      reload();
      return;
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') reload();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [admin, needRefresh, readyToReload, updateServiceWorker, screen]);

  if (!downloading || !admin) return null;
  return <BakeryLoader fullScreen label="Getting the newest version…" />;
}
