/** Clears away test orders once the baker is done testing (TEST-01). */
import { Alert, Button, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { friendlyError } from '../../api/client';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { deleteTestOrders, ordersKey } from './ordersApi';

export function DeleteTestOrders({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deleteTestOrders(shopId),
    onSuccess: ({ deleted }) => {
      void queryClient.invalidateQueries({ queryKey: ordersKey(shopId) });
      notifications.show({ message: deleted === 1 ? 'Deleted 1 test order.' : `Deleted ${deleted} test orders.` });
    },
  });

  const confirm = () =>
    modals.openConfirmModal({
      title: 'Delete all test orders?',
      children: <Text>Every order marked Test is removed from your Sheet, with its items and payments. Real orders stay.</Text>,
      labels: { confirm: 'Delete test orders', cancel: 'Keep them' },
      confirmProps: { color: STATUS_COLOR.error },
      onConfirm: () => remove.mutate(),
    });

  return (
    <Stack gap="xs" align="flex-start">
      <Button variant="subtle" size="compact-sm" color={STATUS_COLOR.error} loading={remove.isPending} onClick={confirm}>
        Delete test orders
      </Button>
      {remove.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t delete test orders">
          {friendlyError(remove.error)}
        </Alert>
      )}
    </Stack>
  );
}
