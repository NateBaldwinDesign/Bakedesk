---
name: ios-pwa-check
description: Use when a change affects how the app behaves on iPhone (Home Screen install, safe areas, standalone mode, storage, offline, printing). Lists the code rules and the owner's on-device checks.
---

# iPhone PWA check

## Code rules
1. Read `docs/spec/11-pwa-and-iphone-requirements.md`.
2. Detect the Home Screen app with `isHomeScreenApp()` (`src/admin/auth/authApi.ts`); detect iPhone or iPad with `isAppleMobile()` (`src/admin/shell/InstallBanner.tsx`). Don't write new user-agent checks.
3. The Home Screen app has its own storage, separate from Safari. Anything saved in Safari (session, dismissed tips) is not there; that is why pairing codes exist.
4. There is no browser back button in the Home Screen app: every screen needs an in-app back control.
5. Pad fixed bars with `env(safe-area-inset-*)`; keep tap targets at least 44 px and input text at least 16 px.
6. Install help and other admin hints never appear on storefront or invoice routes.

## Tests
- Fake the device with `vi.spyOn(navigator, 'userAgent', 'get')` and `Object.defineProperty(navigator, 'standalone', ...)`; restore both after each test.
- Cover Safari on iPhone, the Home Screen app and a computer browser.

## Owner checks (list them in the session report)
- On the iPhone in Safari and in the Home Screen app, in light and dark mode.
- Larger text size (Settings > Accessibility > Display & Text Size) still reads well.
- Nothing hides under the notch or the home bar.
