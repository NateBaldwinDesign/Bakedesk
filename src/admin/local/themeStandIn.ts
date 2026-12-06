/**
 * Takes the place of `src/logic/theme.ts` for shop script code bundled into the site for device reads
 * (FB-05, D-169; swapped in by vite.config.ts). It keeps Chromagentic on the Appearance screen only.
 * Reads never build a theme; if one ever tries, the shop script answers instead.
 */
import { ScriptOnly } from './scriptOnly';

export * from '../../logic/colorInput';

export function buildShopTheme(): never {
  throw new ScriptOnly('Building a theme needs the shop script.');
}
