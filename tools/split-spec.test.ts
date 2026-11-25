import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { specFiles, splitSpec } from './split-spec';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('split-spec', () => {
  it('splits at headings outside code fences and keeps the text verbatim', () => {
    const plan = '# Title\n\nIntro\n\n## 1. First part\n\n```\n## not a heading\n```\n\n## 2A. Second (extra) part\nEnd\n';
    const parts = splitSpec(plan);
    expect(parts.map((part) => part.file)).toEqual(['00-preface.md', '01-first-part.md', '02a-second-part.md']);
    expect(parts[1]!.text).toContain('## not a heading');
    expect(parts.map((part) => part.text).join('')).toBe(plan);
  });

  it('rejects headings without a section number', () => {
    expect(() => splitSpec('## Notes\n')).toThrow(/## 12\. Title/);
  });

  it('docs/spec matches the current plan (run `npm run spec:split` to refresh)', () => {
    const expected = specFiles(read('docs/BUILD_PLAN.md'));
    expect(readdirSync(new URL('../docs/spec/', import.meta.url)).sort()).toEqual([...expected.keys()].sort());
    for (const [file, text] of expected) expect(read(`docs/spec/${file}`), file).toBe(text);
  });
});
