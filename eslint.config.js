// Lint rules that enforce the plan's architecture (docs/BUILD_PLAN.md, Section 0A).
// In flat config, a later block replaces a rule set by an earlier block, so each folder block
// rebuilds its full import list with restrictedImports().
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const COLOR_LIBRARIES = ['@mantine/colors-generator', 'chroma-js', 'tinycolor2', 'color', 'colord', 'culori'];
const NOT_IN_LOGIC = ['react', 'react-dom', 'react/*', 'react-dom/*', '@mantine/*', 'react-router', '@tanstack/*', 'dayjs'];

function restrictedImports({ colorEngine = false, mantineProvider = false, dayjs = false, logic = false, api = false, publicPage = false, firebase = false } = {}) {
  const paths = COLOR_LIBRARIES.map((name) => ({ name, message: 'All colors come from Chromagentic through src/logic/theme.ts.' }));
  if (!colorEngine) {
    paths.push(
      { name: 'chromagentic', message: 'Only src/logic/theme.ts and tools/ may use the color engine.' },
      { name: 'colorjs.io', message: 'Only src/logic/theme.ts and tools/ may use the color engine.' },
    );
  }
  if (!mantineProvider && !logic) {
    paths.push({ name: '@mantine/core', importNames: ['MantineProvider'], message: 'Only ShopThemeProvider renders MantineProvider.' });
  }
  if (!dayjs && !logic) paths.push({ name: 'dayjs', message: 'Use dayjs only inside src/components/dates/.' });

  const patterns = [];
  if (logic) patterns.push({ group: NOT_IN_LOGIC, message: 'Shared logic must stay pure TypeScript so Apps Script can run it.' });
  if (api) patterns.push({ group: ['@mantine/*', '!@mantine/store'], message: 'src/api/ may only use @mantine/store from Mantine.' });
  if (publicPage) patterns.push({ group: ['**/admin', '**/admin/**'], message: 'Public pages must not load admin code.' });
  if (!firebase) patterns.push({ group: ['firebase', 'firebase/*', '@firebase/*'], message: 'Only src/api/publishedMenuLive.ts loads Firebase, after the page shows.' });
  return ['error', { paths, patterns }];
}

const storageMessage = 'Use src/storage.ts for browser storage.';
const fetchMessage = 'Use src/api/client.ts for network calls.';
const GOOGLE_SERVICES = ['SpreadsheetApp', 'DriveApp', 'DocumentApp', 'MailApp', 'GmailApp', 'PropertiesService', 'LockService', 'CacheService', 'ScriptApp', 'Session', 'UrlFetchApp', 'ContentService', 'HtmlService', 'Utilities', 'Logger'];
function restrictedGlobals({ storage = false, network = false, google = false } = {}) {
  const names = google ? GOOGLE_SERVICES.map((name) => ({ name, message: 'Only apps-script/src/Google.ts touches Google services.' })) : [];
  if (!storage) names.push({ name: 'localStorage', message: storageMessage }, { name: 'sessionStorage', message: storageMessage }, { name: 'indexedDB', message: storageMessage });
  if (!network) names.push({ name: 'fetch', message: fetchMessage });
  const properties = ['window', 'globalThis', 'self'].flatMap((object) =>
    names.map(({ name, message }) => ({ object, property: name, message })),
  );
  // A rule given only a severity keeps the earlier block's options, so switch it off when empty.
  if (names.length === 0) return { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' };
  return {
    'no-restricted-globals': ['error', ...names],
    'no-restricted-properties': ['error', ...properties],
  };
}

const HTML_RULE = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message: 'Only RecipePreview and PostPreview may set HTML, after DOMPurify (Section 0, rule 9; D-260).',
};
const COLOR_SYNTAX_RULES = [
  {
    selector: "JSXAttribute[name.name='style'] Property[key.name=/^(color|background|backgroundColor|borderColor|fill|stroke|outlineColor)$/]",
    message: 'Set colors through the theme or CSS variables, not inline styles.',
  },
  {
    selector:
      "JSXAttribute[name.name=/^(c|bg|color)$/] > Literal[value=/^(red|pink|grape|violet|indigo|blue|cyan|teal|green|lime|yellow|orange|dark|white|black)(\\.[0-9])?$/]",
    message: 'Use theme names such as STATUS_COLOR.error instead of raw hue names.',
  },
];
// Admin edit pages put Save in `EditPage`, and sheets use `SheetSave` (D-080).
const SAVE_BUTTON_RULE = {
  selector: "JSXOpeningElement[name.name='Button']:has(JSXAttribute[name.name='type'][value.value='submit'])",
  message: 'Put the Save button in EditPage (pages) or SheetSave (sheets), not in the form itself (D-080).',
};
const restrictedSyntax = ({ html = false, saveButton = false } = {}) => [
  'error',
  ...(html ? [] : [HTML_RULE]),
  ...(saveButton ? [SAVE_BUTTON_RULE] : []),
  ...COLOR_SYNTAX_RULES,
];

export default tseslint.config(
  { ignores: ['dist', 'dist-script', 'vendor', '.agents', 'public/script', 'coverage', 'node_modules'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      'no-console': 'error',
      'no-restricted-imports': restrictedImports(),
      ...restrictedGlobals(),
      'no-restricted-syntax': restrictedSyntax(),
    },
  },
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.flat.recommended.rules,
  },
  { files: ['src/logic/**', 'functions/**'], rules: { 'no-restricted-imports': restrictedImports({ logic: true }) } },
  { files: ['src/logic/theme.ts', 'src/logic/theme.test.ts'], rules: { 'no-restricted-imports': restrictedImports({ logic: true, colorEngine: true }) } },
  {
    files: ['apps-script/src/**'],
    ignores: ['apps-script/src/Google.ts', '**/*.d.ts', '**/*.test.ts'],
    rules: { 'no-restricted-imports': restrictedImports({ logic: true }), ...restrictedGlobals({ google: true }) },
  },
  { files: ['apps-script/src/*.test.ts'], rules: { 'no-restricted-imports': restrictedImports({ logic: true }) } },
  { files: ['src/api/**'], rules: { 'no-restricted-imports': restrictedImports({ api: true }) } },
  { files: ['src/api/publishedMenuLive.ts'], rules: { 'no-restricted-imports': restrictedImports({ api: true, firebase: true }) } },
  { files: ['src/storefront/**', 'src/invoice/**', 'src/blog/**'], rules: { 'no-restricted-imports': restrictedImports({ publicPage: true }) } },
  { files: ['src/admin/**/*.tsx', 'src/blogAdmin/**/*.tsx'], ignores: ['**/*.test.tsx'], rules: { 'no-restricted-syntax': restrictedSyntax({ saveButton: true }) } },
  { files: ['src/admin/goods/RecipePreview.tsx', 'src/blogAdmin/PostPreview.tsx'], rules: { 'no-restricted-syntax': restrictedSyntax({ html: true, saveButton: true }) } },
  { files: ['src/theme/ShopThemeProvider.tsx'], rules: { 'no-restricted-imports': restrictedImports({ mantineProvider: true }) } },
  { files: ['src/components/dates/**'], rules: { 'no-restricted-imports': restrictedImports({ dayjs: true }) } },
  { files: ['src/storage.ts'], rules: restrictedGlobals({ storage: true }) },
  { files: ['src/api/client.ts'], rules: restrictedGlobals({ network: true }) },
  // The drop page share-preview function reads the published menu at Cloudflare's edge (SITE-03, D-225).
  { files: ['functions/**'], ignores: ['**/*.test.ts'], rules: restrictedGlobals({ network: true }) },
  { files: ['**/*.test.{ts,tsx}', 'tests/**'], rules: restrictedGlobals({ storage: true, network: true }) },
  {
    files: ['tools/**', 'vite.config.ts', '*.config.{js,cjs,ts}'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-console': 'off',
      'no-restricted-imports': restrictedImports({ colorEngine: true }),
      ...restrictedGlobals({ storage: true, network: true }),
    },
  },
  {
    files: ['**/*.{js,cjs,mjs}'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-console': 'off' },
  },
);
