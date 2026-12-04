import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { writeRoutePages } from './route-pages';

let outDir = '';
afterEach(async () => {
  if (outDir) await rm(outDir, { recursive: true, force: true });
});

describe('writeRoutePages (D-136)', () => {
  it('puts a copy of the app page at each address', async () => {
    outDir = await mkdtemp(join(tmpdir(), 'bakedesk-route-pages-'));
    await writeFile(join(outDir, 'index.html'), '<p>app</p>');
    await writeRoutePages(outDir, ['request', 'admin', 'admin/more/alerts']);
    for (const path of ['request', 'admin', 'admin/more/alerts']) {
      expect(await readFile(join(outDir, path, 'index.html'), 'utf8')).toBe('<p>app</p>');
    }
  });
});
