import { Stack } from '@mantine/core';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { useAdminContext } from '../shell/AdminShell';
import { SetupChecklist } from './SetupChecklist';

/** Orders tab: the setup checklist until the shop is ready, then the list (built in a later card; plan Section 8). */
export function OrdersScreen() {
  const { shopId } = useAdminContext();
  return (
    <Stack gap="lg">
      <ScreenPlaceholder title="Orders">
        No orders yet. New requests from your storefront will show up here.
      </ScreenPlaceholder>
      <SetupChecklist shopId={shopId} />
    </Stack>
  );
}
