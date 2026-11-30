import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderDefaultTheme } from './build-default-theme';

describe('src/theme/generated/defaultTheme.ts', () => {
  it('matches what `npm run theme:default` would write today', () => {
    const path = fileURLToPath(new URL('../src/theme/generated/defaultTheme.ts', import.meta.url));
    expect(readFileSync(path, 'utf8'), 'The default theme is stale. Run `npm run theme:default`.').toBe(
      renderDefaultTheme(),
    );
  });
});
