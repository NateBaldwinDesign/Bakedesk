import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SHOP_THEME } from './src/theme/generated/defaultTheme.ts';
import { ROUTE_PATHS } from './src/routePaths.ts';
import { routePages } from './tools/route-pages.ts';
import { deploymentVersion } from './tools/deployment-version.ts';
import { APP_FILES_SCRIPT, appFilesSplit } from './tools/appFiles.ts';
import { STOREFRONT_TITLE, pageTitle } from './src/siteBrand.ts';
import { isFirebaseProjectId } from './src/logic/publishedMenu.ts';

const chromagentic = fileURLToPath(new URL('./vendor/chromagentic/src/index.ts', import.meta.url));
const themeModule = fileURLToPath(new URL('./src/logic/theme.ts', import.meta.url));
const themeStandIn = fileURLToPath(new URL('./src/admin/local/themeStandIn.ts', import.meta.url));
const scriptSource = fileURLToPath(new URL('./apps-script/src/', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
  displayName: string;
};
const { light, dark } = DEFAULT_SHOP_THEME.roles;
/** Named in the page so the drop page share-preview function can find the published menu (SITE-03). */
const projectSetting = process.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '';
const firebaseProject = isFirebaseProjectId(projectSetting) ? projectSetting : '';

/** Fills the %BD_*% placeholders in index.html from package.json and the generated default theme. */
const htmlValues = (): Plugin => ({
  name: 'bakedesk-html-values',
  transformIndexHtml: (html) =>
    html
      .replaceAll('%BD_APP_NAME%', pkg.displayName)
      .replaceAll('%BD_STOREFRONT_TITLE%', STOREFRONT_TITLE)
      .replaceAll('%BD_LIGHT_BACKGROUND%', light.background)
      .replaceAll('%BD_DARK_BACKGROUND%', dark.background)
      .replaceAll('%BD_FIREBASE_PROJECT%', firebaseProject),
});

/**
 * Shop script code in the site (admin device reads, FB-05) gets an engine-free stand-in for theme.ts, so
 * Chromagentic still loads only on Appearance (D-169). The shop script's own bundle is built by esbuild, not here.
 */
const deviceReadsTheme = (): Plugin => ({
  name: 'bakedesk-device-reads-theme',
  apply: 'build',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer?.startsWith(scriptSource) || !source.includes('logic/theme')) return null;
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
    return resolved?.id === themeModule ? themeStandIn : null;
  },
});

const appIcons = [
  { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
  { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
  { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
];

/**
 * The blog admin's own Home Screen app on annathanfarms.com/admin (BLOG-05, D-232). The blog admin points the page at
 * this file, so the Home Screen app gets its own name and opens straight to Posts.
 */
const blogAdminManifest = (): Plugin => ({
  name: 'bakedesk-blog-admin-manifest',
  apply: 'build',
  generateBundle() {
    const name = `${pkg.displayName} Blog`;
    this.emitFile({
      type: 'asset',
      fileName: 'blog-admin.webmanifest',
      source: JSON.stringify({
        id: '/admin/',
        name,
        short_name: name,
        start_url: '/admin/',
        scope: '/admin/',
        display: 'standalone',
        background_color: light.background,
        theme_color: light.background,
        icons: appIcons.map((icon) => ({ ...icon, src: `/${icon.src}` })),
      }),
    });
  },
});

const appFiles = appFilesSplit();

export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  define: {
    __APP_NAME__: JSON.stringify(pkg.displayName),
    __APP_VERSION__: JSON.stringify(deploymentVersion(pkg.version, process.env.BAKEDESK_DEPLOYMENT_NUMBER)),
    // Changes with every deploy, so saved data from an older build is thrown away.
    __APP_BUILD__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'),
  },
  resolve: {
    alias: { chromagentic },
  },
  build: {
    manifest: true,
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Every page loads zod and the shared contracts together, so keep them in one file. The color input
          // checks ride along so admin device reads (FB-05) don't pull in the Chromagentic theme chunk.
          // `app` keeps everything the first page loads in one file: without it, adding the blog admin's pages split
          // it into dozens of small files and every first load grew by about 8 KB (D-232).
          groups: [
            { name: 'schemas', test: /[\\/](zod[\\/]|src[\\/]logic[\\/](contracts|colorInput)\.ts)/ },
            { name: 'app', tags: ['$initial'] },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    htmlValues(),
    deviceReadsTheme(),
    blogAdminManifest(),
    routePages(ROUTE_PATHS, pageTitle),
    appFiles.plugin,
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon-180.png'],
      includeManifestIcons: false,
      manifest: {
        id: './',
        name: pkg.displayName,
        short_name: pkg.displayName,
        start_url: './admin/',
        scope: './',
        display: 'standalone',
        background_color: light.background,
        theme_color: light.background,
        icons: appIcons,
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // Address pages are copies of index.html; the service worker serves index.html for them.
        // The large app icons are only read when the app is installed, so they aren't kept for offline use.
        globIgnores: ['script/**', '*/**/index.html', '404.html', 'icons/icon-512*.png'],
        // Customer phones keep only what customer pages need; the baker's files are kept by `sw-app-files.js` on
        // devices that open the admin (PERF-01, D-243).
        manifestTransforms: [appFiles.manifestTransform],
        importScripts: [APP_FILES_SCRIPT],
        // The app stands in for the admin's addresses, so the baker's Home Screen app opens offline (D-191).
        // Customer pages come from the network instead (below), so a fresh visit always gets the newest version.
        directoryIndex: null,
        navigateFallback: 'index.html',
        navigateFallbackAllowlist: [/^\/admin(\/|$)/],
        // The shop script files are for the baker to open and copy, not app pages. The blog is its own plain
        // pages (BLOG-01), so the app never stands in for them, nor for the sitemap, feed, robots.txt (BLOG-04) and ads.txt (BLOG-23).
        navigateFallbackDenylist: [/\/script\//, /\/blog(\/|$)/, /^\/(sitemap\.xml|rss\.xml|robots\.txt|ads\.txt)$/],
        runtimeCaching: [
          {
            // Customer pages: the newest page from the network, and the kept page only offline (PERF-01, D-243). The test is copied into the service worker, so it can't use names from here.
            urlPattern: ({ request, url }) =>
              request.mode === 'navigate' &&
              !/^\/(admin|script|blog)(\/|$)/.test(url.pathname) &&
              !/^\/(sitemap\.xml|rss\.xml|robots\.txt|ads\.txt)$/.test(url.pathname),
            handler: 'NetworkOnly',
            options: { precacheFallback: { fallbackURL: 'index.html' } },
          },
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
    // CI sets the live Firebase project; tests pass one in only where they need it.
    env: { VITE_FIREBASE_PROJECT_ID: '', VITE_FIREBASE_API_KEY: '' },
    projects: [
      {
        extends: true,
        test: {
          name: 'logic',
          environment: 'node',
          include: ['src/logic/**/*.test.ts', 'apps-script/**/*.test.ts', 'tools/**/*.test.ts', 'functions/**/*.test.ts'],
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
          // Long form walk-throughs can pass 5 seconds on GitHub's slower machines.
          testTimeout: 20_000,
        },
      },
    ],
  },
});
