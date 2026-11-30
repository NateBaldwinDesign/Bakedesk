/** Stores this device's light/dark choice (Automatic, Light or Dark) through storage.ts. */
import { isMantineColorScheme, type MantineColorScheme, type MantineColorSchemeManager } from '@mantine/core';
import { readString, removeItem, subscribe, writeString } from '../storage';

const KEY = 'color-scheme';

export function createColorSchemeManager(): MantineColorSchemeManager {
  let unsubscribe: (() => void) | undefined;
  return {
    get: (defaultValue) => {
      const value = readString(KEY);
      return isMantineColorScheme(value) ? value : defaultValue;
    },
    set: (value: MantineColorScheme) => writeString(KEY, value),
    subscribe: (onUpdate) => {
      unsubscribe = subscribe(KEY, (value) => {
        if (isMantineColorScheme(value)) onUpdate(value);
      });
    },
    unsubscribe: () => {
      unsubscribe?.();
      unsubscribe = undefined;
    },
    clear: () => removeItem(KEY),
  };
}
