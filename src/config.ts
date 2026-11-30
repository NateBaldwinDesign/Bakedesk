/**
 * Public settings for the whole site. The shop link and Google client ID come from GitHub
 * repository variables at build time (docs/SETUP.md). Never put a secret here: this file ships to browsers.
 */
import { parseShopId } from './api/shop';

/** Rename the app in package.json `displayName` (plan: `{{APP_NAME}}`). */
export const APP_NAME = __APP_NAME__;
export const APP_VERSION = __APP_VERSION__;
/** The oldest shop script this app works with (plan Section 6, Versioning). */
export const MIN_SCRIPT_VERSION = '0.1.0';

const CLIENT_ID = /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/;

export interface SiteEnv {
  VITE_SHOP_URL?: string;
  VITE_GOOGLE_CLIENT_ID?: string;
}

/** Reads the build settings; a missing or malformed value becomes null so the site shows "not set up yet". */
export function readSiteConfig(env: SiteEnv) {
  const clientId = (env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
  return {
    shopId: parseShopId(env.VITE_SHOP_URL ?? ''),
    googleClientId: CLIENT_ID.test(clientId) ? clientId : null,
  };
}

const site = readSiteConfig(import.meta.env);
/** The one shop this site serves (plan Section 5.1), or null before the owner sets it up. */
export const SHOP_ID: string | null = site.shopId;
/** OAuth 2.0 Web client ID for admin sign-in (plan Section 5.2), or null before setup. */
export const GOOGLE_CLIENT_ID: string | null = site.googleClientId;
