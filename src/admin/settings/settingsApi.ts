/** The shop's settings, read and saved through the shop script (plan Section 15.6). */
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { alertsConnectDataSchema, alertsTestDataSchema, type AlertsSaveInput } from '../../logic/alertContracts';
import { backupRunDataSchema } from '../../logic/backupContracts';
import { settingsDataSchema } from '../../logic/contracts';
import { DRIVE_FILE_ID, drivePhotoUrl } from '../../logic/drive';
import type { SettingsUploadLogoInput } from '../../logic/setupContracts';
import { adminCall } from '../auth/authApi';

export const settingsKey = (shopId: string) => ['settings', shopId] as const;

/** The logo's picture link, or '' when Settings has none (SF-01). */
export function logoUrl(settings: Record<string, string>): string {
  const fileId = (settings.logo_file_id ?? '').trim();
  return DRIVE_FILE_ID.test(fileId) ? drivePhotoUrl(fileId) : '';
}

export const getSettings = async (shopId: string, signal?: AbortSignal) =>
  (await adminCall(shopId, 'settings.get', { schema: settingsDataSchema, signal })).data;

export const saveSettings = async (shopId: string, values: Record<string, string>) =>
  (await adminCall(shopId, 'settings.save', { schema: settingsDataSchema, payload: { values } })).data;

export const uploadLogo = async (shopId: string, payload: SettingsUploadLogoInput) =>
  (await adminCall(shopId, 'settings.uploadLogo', { schema: settingsDataSchema, payload })).data;

export const removeLogo = async (shopId: string) =>
  (await adminCall(shopId, 'settings.removeLogo', { schema: settingsDataSchema, payload: {} })).data;

/** No point retrying a refusal: an out-of-date shop script answers NOT_FOUND, a signed-out device UNAUTHORIZED. */
const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

export function useShopSettings(shopId: string) {
  return useQuery({
    queryKey: settingsKey(shopId),
    queryFn: ({ signal }) => getSettings(shopId, signal),
    retry: worthRetrying,
    staleTime: 5 * 60_000,
  });
}

export const saveAlerts = async (shopId: string, input: AlertsSaveInput) =>
  (await adminCall(shopId, 'alerts.save', { schema: settingsDataSchema, payload: input })).data;

export const sendTestAlert = async (shopId: string) =>
  (await adminCall(shopId, 'alerts.test', { schema: alertsTestDataSchema, payload: {} })).data;

export const connectTelegram = async (shopId: string) =>
  (await adminCall(shopId, 'alerts.connectTelegram', { schema: alertsConnectDataSchema, payload: {} })).data;

export const runBackup = async (shopId: string) =>
  (await adminCall(shopId, 'backup.run', { schema: backupRunDataSchema, payload: {} })).data;
