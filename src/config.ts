/**
 * Public settings for the whole site. Values in {{DOUBLE_BRACES}} are placeholders the owner
 * fills in (docs/SETUP.md lists each one). Never put a secret here: this file ships to browsers.
 */
/** Rename the app in package.json `displayName` (plan: `{{APP_NAME}}`). */
export const APP_NAME = __APP_NAME__;
export const APP_VERSION = __APP_VERSION__;

/** OAuth 2.0 Web client ID shared by every shop (plan Section 5.2). */
export const GOOGLE_CLIENT_ID = '{{GOOGLE_CLIENT_ID}}';
/** The template Sheet bakers copy during onboarding (plan Section 13). */
export const TEMPLATE_SHEET_ID = '{{TEMPLATE_SHEET_ID}}';
/** The oldest shop script this app works with (plan Section 6, Versioning). */
export const MIN_SCRIPT_VERSION = '0.1.0';

export const isPlaceholder = (value: string) => /^\{\{[A-Z_]+\}\}$/.test(value);
