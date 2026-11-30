/**
 * The only file that touches Google services for now (plan Section 0A, import boundaries).
 * esbuild bundles this as the script's entry; tools/build-script.ts adds the top-level
 * `doGet` and `doPost` functions Apps Script looks for.
 */
import { handleGet, handleRequest, type ShopEnv } from './Main';
import type { ApiResponse } from '../../src/logic/contracts';

const googleEnv: ShopEnv = {
  shopName: () =>
    PropertiesService.getScriptProperties().getProperty('shop_name') ??
    SpreadsheetApp.getActiveSpreadsheet()?.getName() ??
    'My shop',
  setupComplete: () => PropertiesService.getScriptProperties().getProperty('setup_complete') === 'true',
  now: () => new Date(),
};

const reply = (envelope: ApiResponse) =>
  ContentService.createTextOutput(JSON.stringify(envelope)).setMimeType(ContentService.MimeType.JSON);

export function doPost(event: GoogleAppsScript.Events.DoPost) {
  return reply(handleRequest(event.postData?.contents ?? '', googleEnv));
}

export function doGet(event: GoogleAppsScript.Events.DoGet) {
  return reply(handleGet(event.parameter?.action, googleEnv));
}
