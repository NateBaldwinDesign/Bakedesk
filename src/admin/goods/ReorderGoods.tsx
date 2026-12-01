/** Reorder mode on the Goods screen: Move up and Move down set the storefront order (plan Section 7, P3-T07). */
import { useState } from 'react';
import { ActionIcon, Alert, Button, Card, Group, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import type { GoodRecord } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { moveItem, onStorefront } from './goodForm';
import { reorderGoods, storeGoods } from './goodsApi';

const wrap = { overflowWrap: 'anywhere' } as const;

export function ReorderGoods({ shopId, goods, onDone }: { shopId: string; goods: readonly GoodRecord[]; onDone: () => void }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const [order, setOrder] = useState(() => onStorefront(goods));
  const save = useMutation({
    mutationFn: () => reorderGoods(shopId, order.map((good) => good.goodId)),
    onSuccess: (result) => {
      storeGoods(queryClient, shopId, result);
      notifications.show({ color: STATUS_COLOR.success, message: 'Storefront order saved' });
      onDone();
    },
  });

  if (order.length === 0) {
    return (
      <Stack gap="sm" align="flex-start">
        <Text c="dimmed">No goods are on the storefront yet. Goods show there when they’re for sale and Active.</Text>
        <Button variant="light" onClick={onDone}>
          Back to goods
        </Button>
      </Stack>
    );
  }

  return (
    <Stack gap="sm">
      <Text size="sm">This is the order customers see. Featured goods also show in their own section at the top.</Text>
      <Stack component="ul" gap="xs" p={0} m={0} style={{ listStyle: 'none' }} aria-label="Storefront order">
        {order.map((good, index) => (
          <Card key={good.goodId} component="li" withBorder padding="xs">
            <Group justify="space-between" wrap="nowrap">
              <Text fw={600} style={wrap}>
                {index + 1}. {good.name}
              </Text>
              <Group gap={4} wrap="nowrap">
                <ActionIcon
                  variant="default"
                  size={44}
                  aria-label={`Move ${good.name} up`}
                  disabled={index === 0 || save.isPending}
                  onClick={() => setOrder((current) => moveItem(current, index, -1))}
                >
                  <IconArrowUp aria-hidden size={20} />
                </ActionIcon>
                <ActionIcon
                  variant="default"
                  size={44}
                  aria-label={`Move ${good.name} down`}
                  disabled={index === order.length - 1 || save.isPending}
                  onClick={() => setOrder((current) => moveItem(current, index, 1))}
                >
                  <IconArrowDown aria-hidden size={20} />
                </ActionIcon>
              </Group>
            </Group>
          </Card>
        ))}
      </Stack>
      {save.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t save the order">
          <Text size="sm">{save.error instanceof ApiError ? save.error.message : friendlyError(save.error)}</Text>
        </Alert>
      )}
      <Group gap="sm">
        <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!online}>
          Save order
        </Button>
        <Button variant="default" onClick={onDone} disabled={save.isPending}>
          Cancel
        </Button>
      </Group>
    </Stack>
  );
}
