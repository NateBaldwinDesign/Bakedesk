import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { checkForUpdate, rememberRegistration } from './updateCheck';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Loads a new version by itself, when it can't lose anything (D-055): straight away if nothing has been
 * typed on this screen, otherwise when the app goes to the background or the person moves to another screen.
 * It looks for a new version whenever the app comes back to the front and every hour, because the Home Screen
 * app on iPhone often wakes up without reloading (D-057).
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW: (_url, registration) => rememberRegistration(registration) });
  const typed = useRef(false);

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
    const onScreenChange = () => {
      typed.current = false;
    };
    document.addEventListener('input', onInput, true);
    window.addEventListener('hashchange', onScreenChange);
    return () => {
      document.removeEventListener('input', onInput, true);
      window.removeEventListener('hashchange', onScreenChange);
    };
  }, []);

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
    window.addEventListener('hashchange', reload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('hashchange', reload);
    };
  }, [needRefresh, updateServiceWorker]);

  return null;
}
