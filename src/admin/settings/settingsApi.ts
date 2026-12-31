/** The shop's settings, read and saved through the shop script (plan Section 15.6). */
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { alertsTestDataSchema, emailsTestDataSchema, type AlertsSaveInput } from '../../logic/alertContracts';
import { backupRunDataSchema } from '../../logic/backupContracts';
import { settingsDataSchema, type SettingsData } from '../../logic/contracts';
import { DRIVE_FILE_ID, drivePhotoUrl } from '../../logic/drive';
import type { SettingsUploadHeroInput, SettingsUploadLogoInput } from '../../logic/setupContracts';
import { adminCall } from '../auth/authApi';
import { patch, useInstantSave } from '../sync/useInstantSave';

export const settingsKey = (shopId: string) => ['settings', shopId] as const;

function photoUrl(fileId = ''): string {
  return DRIVE_FILE_ID.test(fileId.trim()) ? drivePhotoUrl(fileId.trim()) : '';
}

/** The logo's picture link, or '' when Settings has none (SF-01). */
export const logoUrl = (settings: Record<string, string>): string => photoUrl(settings.logo_file_id);

/** The optional storefront header logo's picture link, or '' when Settings has none (SF-HEADER-01). */
export const headerLogoUrl = (settings: Record<string, string>): string => photoUrl(settings.header_logo_file_id);

/** The second header logo's picture link, for example a dark mode version (SF-HEADER-02). */
export const headerLogo2Url = (settings: Record<string, string>): string => photoUrl(settings.header_logo_2_file_id);

/** The storefront hero image's link, or '' when Settings has none (SF-02). It is saved as `cover_file_id`. */
export const heroUrl = (settings: Record<string, string>): string => photoUrl(settings.cover_file_id);

export const getSettings = async (shopId: string, signal?: AbortSignal) =>
  (await adminCall(shopId, 'settings.get', { schema: settingsDataSchema, signal })).data;

export const saveSettings = async (shopId: string, values: Record<string, string>) =>
  (await adminCall(shopId, 'settings.save', { schema: settingsDataSchema, payload: { values } })).data;

export const uploadLogo = async (shopId: string, payload: SettingsUploadLogoInput) =>
  (await adminCall(shopId, 'settings.uploadLogo', { schema: settingsDataSchema, payload })).data;

export const removeLogo = async (shopId: string) =>
  (await adminCall(shopId, 'settings.removeLogo', { schema: settingsDataSchema, payload: {} })).data;

export const uploadHeaderLogo = async (shopId: string, payload: SettingsUploadLogoInput) =>
  (await adminCall(shopId, 'settings.uploadHeaderLogo', { schema: settingsDataSchema, payload })).data;

export const removeHeaderLogo = async (shopId: string) =>
  (await adminCall(shopId, 'settings.removeHeaderLogo', { schema: settingsDataSchema, payload: {} })).data;

export const uploadHeaderLogo2 = async (shopId: string, payload: SettingsUploadLogoInput) =>
  (await adminCall(shopId, 'settings.uploadHeaderLogo2', { schema: settingsDataSchema, payload })).data;

export const removeHeaderLogo2 = async (shopId: string) =>
  (await adminCall(shopId, 'settings.removeHeaderLogo2', { schema: settingsDataSchema, payload: {} })).data;

export const uploadHero = async (shopId: string, payload: SettingsUploadHeroInput) =>
  (await adminCall(shopId, 'settings.uploadHero', { schema: settingsDataSchema, payload })).data;

export const removeHero = async (shopId: string) =>
  (await adminCall(shopId, 'settings.removeHero', { schema: settingsDataSchema, payload: {} })).data;

/** The Our story photo's link, or '' when Settings has none (SF-R06). */
export const aboutPhotoUrl = (settings: Record<string, string>): string => photoUrl(settings.about_image_file_id);

export const uploadAboutPhoto = async (shopId: string, payload: SettingsUploadHeroInput) =>
  (await adminCall(shopId, 'settings.uploadAboutPhoto', { schema: settingsDataSchema, payload })).data;

export const removeAboutPhoto = async (shopId: string) =>
  (await adminCall(shopId, 'settings.removeAboutPhoto', { schema: settingsDataSchema, payload: {} })).data;

/** The landing page's wide photo link, or '' when Settings has none (LANDING-01). */
export const landingPhotoUrl = (settings: Record<string, string>): string => photoUrl(settings.landing_photo_file_id);

export const uploadLandingPhoto = async (shopId: string, payload: SettingsUploadHeroInput) =>
  (await adminCall(shopId, 'settings.uploadLandingPhoto', { schema: settingsDataSchema, payload })).data;

export const removeLandingPhoto = async (shopId: string) =>
  (await adminCall(shopId, 'settings.removeLandingPhoto', { schema: settingsDataSchema, payload: {} })).data;

/** The farmstand's small photo link, or '' when Settings has none (FS-02). */
export const farmstandPhotoUrl = (settings: Record<string, string>): string => photoUrl(settings.farmstand_photo_file_id);

export const uploadFarmstandPhoto = async (shopId: string, payload: SettingsUploadHeroInput) =>
  (await adminCall(shopId, 'settings.uploadFarmstandPhoto', { schema: settingsDataSchema, payload })).data;

export const removeFarmstandPhoto = async (shopId: string) =>
  (await adminCall(shopId, 'settings.removeFarmstandPhoto', { schema: settingsDataSchema, payload: {} })).data;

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


export const runBackup = async (shopId: string) =>
  (await adminCall(shopId, 'backup.run', { schema: backupRunDataSchema, payload: {} })).data;

export const sendTestEmail = async (shopId: string) =>
  (await adminCall(shopId, 'emails.test', { schema: emailsTestDataSchema, payload: {} })).data;

/**
 * Saves Settings values on the save list (D-134): the screen shows them at once and the Sheet gets them in the background.
 * `extra` changes other saved data that follows from these values, such as the theme's accent.
 */
export function useInstantSettings(shopId: string) {
  const save = useInstantSave(shopId);
  return (values: Record<string, string>, label: string, extra: (old: SettingsData) => Partial<SettingsData> = () => ({})) =>
    save({
      action: 'settings.save',
      payload: { values },
      label,
      items: Object.keys(values).map((key) => `settings:${key}`),
      patches: [patch<SettingsData>(settingsKey(shopId), (old) => ({ ...old, ...extra(old), settings: { ...old.settings, ...values } }))],
    });
}
