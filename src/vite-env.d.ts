/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

/** The app name and version from package.json, set by Vite's `define`. */
declare const __APP_NAME__: string;
declare const __APP_VERSION__: string;
/** The deployed commit (first 7 characters), or `local`. */
declare const __APP_BUILD__: string;

interface ImportMetaEnv {
  /** The shop's Apps Script web app link (GitHub variable `SHOP_URL`). */
  readonly VITE_SHOP_URL?: string;
  /** OAuth Web client ID (GitHub variable `GOOGLE_CLIENT_ID`). */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Optional: Firebase project with the published menu copy (STORE-FAST-01). */
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  /** Optional: that project's public Web API key, for admin devices' Firebase sign-in (FB-04). */
  readonly VITE_FIREBASE_API_KEY?: string;
}
