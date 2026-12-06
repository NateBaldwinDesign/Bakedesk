/**
 * Fails when source code contains a color literal (plan Section 0A). Every color must come from
 * Chromagentic through `--mantine-*` or `--bd-*` variables or the shop theme. Run with `npm run check:colors`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Files that may hold color values: generated output, the seed presets and black-on-white print rules. */
const ALLOWED = [/^src\/theme\/generated\//, /^src\/logic\/(theme|colorInput)\.ts$/, /^src\/styles\/print\.css$/, /\.test\.tsx?$/, /__snapshots__/];

const CSS_NAMED = 'white|black|red|green|blue|yellow|orange|purple|pink|gr[ae]y|brown|navy|teal|olive|maroon|lime|aqua|fuchsia|silver|cyan|magenta|gold|beige|ivory|khaki|coral|salmon|tan|violet|indigo|crimson';
const MANTINE_HUES = 'dark|gray|red|pink|grape|violet|indigo|blue|cyan|teal|green|lime|yellow|orange|white|black';

const RULES: { name: string; pattern: RegExp; files: RegExp }[] = [
  { name: 'hex color', pattern: /(?<![\w&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi, files: /\.(tsx?|css)$/ },
  { name: 'color function', pattern: /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/gi, files: /\.(tsx?|css)$/ },
  { name: 'named color', pattern: new RegExp(`:[^;{}]*\\b(?:${CSS_NAMED})\\b`, 'gi'), files: /\.css$/ },
  {
    name: 'raw Mantine hue (use STATUS_COLOR or the accent)',
    pattern: new RegExp(`\\b(?:color|c|bg|iconColor)\\s*[=:]\\s*\\{?\\s*['"](?:${MANTINE_HUES})(?:\\.\\d)?['"]`, 'g'),
    files: /\.tsx?$/,
  },
  { name: 'raw Mantine hue variable', pattern: new RegExp(`--mantine-color-(?:${MANTINE_HUES})(?:-\\d|\\b)`, 'g'), files: /\.(tsx?|css)$/ },
];

/** Blanks out comments so they can mention colors, keeping line numbers intact. */
const stripComments = (text: string) =>
  text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"])\/\/.*$/gm, '$1');

export function findColorLiterals(path: string, text: string): string[] {
  if (ALLOWED.some((a) => a.test(path))) return [];
  const lines = stripComments(text).split('\n');
  const problems: string[] = [];
  for (const rule of RULES) {
    if (!rule.files.test(path)) continue;
    lines.forEach((line, i) => {
      for (const match of line.matchAll(rule.pattern)) problems.push(`${path}:${i + 1}: ${rule.name}: ${match[0].trim()}`);
    });
  }
  return problems;
}

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const problems = [...walk(join(root, 'src'))].flatMap((file) =>
    findColorLiterals(relative(root, file).split('\\').join('/'), readFileSync(file, 'utf8')),
  );
  if (problems.length) {
    console.error(`Found ${problems.length} color literal(s). Use theme variables instead:\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log('No color literals found.');
}
