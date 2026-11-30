import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { SCRIPT_VERSION } from '../apps-script/src/Main';
import { bundleShopScript } from './build-script';

/** Runs the bundle the way Apps Script does: one global scope with Google's services in it. */
function loadInFakeAppsScript(code: string) {
  const sandbox: Record<string, unknown> = {
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (content: string) => ({ content, setMimeType: function (this: object) { return this; } }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key: string) => (key === 'shop_name' ? 'Crumb & Co' : null) }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => null },
  };
  runInNewContext(code, sandbox);
  return sandbox as { doGet: (e: unknown) => { content: string }; doPost: (e: unknown) => { content: string } };
}

describe('build:script', () => {
  it('bundles a script whose top-level doPost and doGet answer ping', async () => {
    const code = await bundleShopScript('1234567890-abc123.apps.googleusercontent.com');
    expect(code).toContain('"1234567890-abc123.apps.googleusercontent.com"');
    expect(code).toMatch(/^function doGet\(e\)/m);
    expect(code).toMatch(/^function doPost\(e\)/m);
    expect(code).toMatch(/^function authorize\(e\)/m);

    const script = loadInFakeAppsScript(code);
    const posted = JSON.parse(script.doPost({ postData: { contents: '{"action":"ping"}', type: 'text/plain' } }).content);
    expect(posted).toMatchObject({ ok: true, data: { shopName: 'Crumb & Co', scriptVersion: SCRIPT_VERSION } });

    const got = JSON.parse(script.doGet({ parameter: { action: 'ping' } }).content);
    expect(got).toMatchObject({ ok: true });
  });

  it('answers instead of crashing when doGet or doPost is run by hand in the editor', async () => {
    const script = loadInFakeAppsScript(await bundleShopScript());
    expect(JSON.parse(script.doGet(undefined).content)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(JSON.parse(script.doPost(undefined).content)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });
});
