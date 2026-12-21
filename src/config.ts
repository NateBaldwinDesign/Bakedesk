/**
 * Public settings for the whole site. The shop link and Google client ID come from GitHub
 * repository variables at build time (docs/SETUP.md). Never put a secret here: this file ships to browsers.
 */
import { parseGoogleClientId, parseShopId } from './api/shop';
import { isFirebaseApiKey, isFirebaseProjectId } from './logic/publishedMenu';

/** Rename the app in package.json `displayName` (plan: `{{APP_NAME}}`). */
export const APP_NAME = __APP_NAME__;
export const APP_VERSION = __APP_VERSION__;
export const APP_BUILD = __APP_BUILD__;
/** The oldest shop script this app works with (plan Section 6, Versioning). */
export const MIN_SCRIPT_VERSION = '0.101.0';

export interface SiteEnv {
  VITE_SHOP_URL?: string;
  VITE_GOOGLE_CLIENT_ID?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_API_KEY?: string;
}

const parseFirebaseProjectId = (value: string) => (isFirebaseProjectId(value.trim()) ? value.trim() : null);
const parseFirebaseApiKey = (value: string) => (isFirebaseApiKey(value.trim()) ? value.trim() : null);

/** Reads the build settings; a missing or malformed value becomes null so the site shows "not set up yet". */
export function readSiteConfig(env: SiteEnv) {
  return {
    shopId: parseShopId(env.VITE_SHOP_URL ?? ''),
    googleClientId: parseGoogleClientId(env.VITE_GOOGLE_CLIENT_ID ?? ''),
    firebaseProjectId: parseFirebaseProjectId(env.VITE_FIREBASE_PROJECT_ID ?? ''),
    firebaseApiKey: parseFirebaseApiKey(env.VITE_FIREBASE_API_KEY ?? ''),
  };
}

const site = readSiteConfig(import.meta.env);
/** The one shop this site serves (plan Section 5.1), or null before the owner sets it up. */
export const SHOP_ID: string | null = site.shopId;
/** OAuth 2.0 Web client ID for admin sign-in (plan Section 5.2), or null before setup. */
export const GOOGLE_CLIENT_ID: string | null = site.googleClientId;
/** The baker's Firebase project holding the published menu copy (STORE-FAST-01), or null when it isn't set up. */
export const FIREBASE_PROJECT_ID: string | null = site.firebaseProjectId;
/** The Firebase project's public Web API key, so admin devices can sign in to Firebase (FB-04), or null when it isn't set up. */
export const FIREBASE_API_KEY: string | null = site.firebaseApiKey;
