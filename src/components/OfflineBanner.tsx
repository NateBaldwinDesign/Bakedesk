import { Alert } from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { STATUS_COLOR } from '../theme/shopTheme';

/** True while the device has a connection. Use it to turn off actions that must reach the Sheet now (emails, photos, new items); quick changes go on the save list instead (D-134). */
export const useOnline = () => useNetwork().online;

/** Offline notice (plan Section 11, D-134). */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <Alert color={STATUS_COLOR.warning} title="You're offline" mb="md" role="status">
      You're seeing what was last saved on this device. Changes you make are kept here and sent to your Sheet when
      you're back online. Emails, photos and new items need a connection.
    </Alert>
  );
}
