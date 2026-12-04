import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SHOP_THEME } from './src/theme/generated/defaultTheme.ts';
import { ROUTE_PATHS } from './src/routePaths.ts';
import { routePages } from './tools/route-pages.ts';

const chromagentic = fileURLToPath(new URL('./vendor/chromagentic/src/index.ts', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
  displayName: string;
};
const { light, dark } = DEFAULT_SHOP_THEME.roles;

/** Fills the %BD_*% placeholders in index.html from package.json and the generated default theme. */
const htmlValues = (): Plugin => ({
  name: 'bakedesk-html-values',
  transformIndexHtml: (html) =>
    html
      .replaceAll('%BD_APP_NAME%', pkg.displayName)
      .replaceAll('%BD_LIGHT_BACKGROUND%', light.background)
      .replaceAll('%BD_DARK_BACKGROUND%', dark.background),
});

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  define: {
    __APP_NAME__: JSON.stringify(pkg.displayName),
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Changes with every deploy, so saved data from an older build is thrown away.
    __APP_BUILD__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'),
  },
  resolve: {
    alias: { chromagentic },
  },
  build: {
    manifest: true,
    target: 'es2022',
  },
  plugins: [
    react(),
    htmlValues(),
    routePages(ROUTE_PATHS),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon-180.png'],
      manifest: {
        id: './',
        name: pkg.displayName,
        short_name: pkg.displayName,
        start_url: './admin/',
        scope: './',
        display: 'standalone',
        background_color: light.background,
        theme_color: light.background,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // Address pages are copies of index.html; the service worker serves index.html for them.
        globIgnores: ['script/**', '*/**/index.html'],
        navigateFallback: 'index.html',
        // The shop script files are for the baker to open and copy, not app pages.
        navigateFallbackDenylist: [/\/script\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.hostname === 'drive.google.com' || url.hostname.endsWith('googleusercontent.com'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'drive-images',
              expiration: { maxEntries: 100, maxAgeSeconds: 30 * 24 * 60 * 60 },
            },
          },
        ],
      },
    }),
  ],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'logic',
          environment: 'node',
          include: ['src/logic/**/*.test.ts', 'apps-script/**/*.test.ts', 'tools/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: ['src/logic/**'],
          setupFiles: ['tests/setup.ts'],
          css: false,
        },
      },
    ],
  },
});
