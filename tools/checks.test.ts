import { describe, expect, it } from 'vitest';
import { firstLoadFiles } from './check-budget';
import { findColorLiterals } from './check-colors';
import { undocumentedPackages } from './check-deps';

describe('check-colors', () => {
  it.each([
    ['src/a.css', '.x { color: #fff; }', 'hex color'],
    ['src/a.tsx', "const c = 'rgba(0, 0, 0, 0.5)';", 'color function'],
    ['src/a.css', '.x { border: 1px solid white; }', 'named color'],
    ['src/a.tsx', '<Button color="teal">Go</Button>', 'raw Mantine hue'],
    ['src/a.tsx', "<Text c={'red.6'}>Oops</Text>", 'raw Mantine hue'],
    ['src/a.css', '.x { color: var(--mantine-color-red-6); }', 'raw Mantine hue variable'],
  ])('flags %s: %s', (path, text, rule) => {
    expect(findColorLiterals(path, text).join()).toContain(rule);
  });

  it.each([
    ['src/a.css', '.x { color: var(--bd-color-accent-text); background: transparent; }'],
    ['src/a.tsx', '<Button color={STATUS_COLOR.error}>Remove</Button>'],
    ['src/a.tsx', "navigate('#/admin'); // the olive default is #4F5D2F"],
    ['src/a.css', '/* white text on the accent */ .x { color: var(--bd-color-text-on-accent); }'],
    ['src/theme/generated/defaultTheme.ts', "accent: '#4b582b'"],
    ['src/logic/theme.ts', "{ accent: '#4F5D2F' }"],
  ])('allows %s: %s', (path, text) => {
    expect(findColorLiterals(path, text)).toEqual([]);
  });

  it('reports the line number', () => {
    expect(findColorLiterals('src/a.css', '.x {\n  color: #000;\n}')).toEqual(['src/a.css:2: hex color: #000']);
  });
});

describe('check-deps', () => {
  it('lists packages with no decision entry', () => {
    const pkg = { dependencies: { react: '19', zod: '4' }, devDependencies: { vitest: '5' } };
    expect(undocumentedPackages(pkg, 'We use `react` and `vitest`. zod is mentioned without backticks.')).toEqual(['zod']);
  });
});

describe('check-budget', () => {
  it('counts the entry, the routes and their shared chunks once each', () => {
    const manifest = {
      'index.html': { file: 'assets/index.js', imports: ['_shared.js'], css: ['assets/index.css'] },
      '_shared.js': { file: 'assets/shared.js' },
      'src/admin.tsx': { file: 'assets/admin.js', imports: ['index.html', '_shared.js'], css: ['assets/admin.css'] },
      'src/other.tsx': { file: 'assets/other.js' },
    };
    expect(firstLoadFiles(manifest, ['src/admin.tsx'])).toEqual({
      js: ['assets/index.js', 'assets/shared.js', 'assets/admin.js'],
      css: ['assets/index.css', 'assets/admin.css'],
    });
  });
});
