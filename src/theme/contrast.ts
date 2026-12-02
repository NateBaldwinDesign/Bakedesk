/**
 * This device's contrast choice: increased contrast on or off, saved through storage.ts.
 * With no saved choice it follows the system setting (`prefers-contrast: more`, such as iOS Increase Contrast).
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useMediaQuery } from '@mantine/hooks';
import { readString, subscribe as subscribeToOtherTabs, writeString } from '../storage';
import { CONTRAST_ATTRIBUTE } from './shopTheme';

const KEY = 'contrast';
type ContrastChoice = 'more' | 'normal';

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  const stopOtherTabs = subscribeToOtherTabs(KEY, listener);
  return () => {
    listeners.delete(listener);
    stopOtherTabs();
  };
}

function savedChoice(): ContrastChoice | null {
  const value = readString(KEY);
  return value === 'more' || value === 'normal' ? value : null;
}

/** Whether increased contrast is on, and a setter that saves the choice on this device. */
export function useHighContrast(): [boolean, (on: boolean) => void] {
  const saved = useSyncExternalStore(subscribe, savedChoice, () => null);
  const systemMore = useMediaQuery('(prefers-contrast: more)', false, { getInitialValueInEffect: false }) ?? false;
  const setHighContrast = useCallback((on: boolean) => {
    writeString(KEY, on ? 'more' : 'normal');
    notify();
  }, []);
  return [saved ? saved === 'more' : systemMore, setHighContrast];
}

/** Keeps `<html data-contrast>` in step with the choice, so the increased-contrast colors apply app-wide. */
export function ContrastAttribute() {
  const [highContrast] = useHighContrast();
  useEffect(() => {
    document.documentElement.setAttribute(CONTRAST_ATTRIBUTE, highContrast ? 'more' : 'normal');
  }, [highContrast]);
  return null;
}
