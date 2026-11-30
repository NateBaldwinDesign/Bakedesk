import { Alert } from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { STATUS_COLOR } from '../theme/shopTheme';

/** True while the device has a connection. Use it to turn off buttons that change shop data (no write queue in v1). */
export const useOnline = () => useNetwork().online;

/** Read-only offline notice (plan Section 11). */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <Alert color={STATUS_COLOR.warning} title="You're offline" mb="md" role="status">
      You're seeing what was last saved on this device. Changes are turned off until you're back online.
    </Alert>
  );
}
