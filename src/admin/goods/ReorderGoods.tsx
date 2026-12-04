/** Reorder mode on the Goods screen: Move up and Move down set the storefront order (plan Section 7, P3-T07). */
import { useState } from 'react';
import { ActionIcon, Button, Card, Group, Stack, Text } from '@mantine/core';
import { IconArrowDown, IconArrowUp } from '@tabler/icons-react';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { moveItem, onStorefront } from './goodForm';
import { goodsKey } from './goodsApi';
import { showInstantSaved } from '../../components/savedToast';
import { patch, useInstantSave } from '../sync/useInstantSave';

const wrap = { overflowWrap: 'anywhere' } as const;

/** What `goods.reorder` writes: the storefront goods first in the new order, then the rest, numbered from 1. */
export function inStorefrontOrder(goods: readonly GoodRecord[], goodIds: readonly string[]): GoodRecord[] {
  const byId = new Map(goods.map((good) => [good.goodId, good]));
  const first = goodIds.flatMap((id) => byId.get(id) ?? []);
  const rest = goods.filter((good) => !goodIds.includes(good.goodId));
  return [...first, ...rest].map((good, index) => ({ ...good, sort: index + 1 }));
}

export function ReorderGoods({ shopId, goods, onDone }: { shopId: string; goods: readonly GoodRecord[]; onDone: () => void }) {
  const saveChange = useInstantSave(shopId);
  const [order, setOrder] = useState(() => onStorefront(goods));
  const save = () => {
    const goodIds = order.map((good) => good.goodId);
    void saveChange({
      action: 'goods.reorder',
      payload: { goodIds },
      label: 'Change the storefront order',
      // The script can renumber every good, the ones off the storefront too.
      items: goods.map((good) => `goods:${good.goodId}`),
      patches: [patch<GoodsData>(goodsKey(shopId), (old) => ({ ...old, goods: inStorefrontOrder(old.goods, goodIds) }))],
    });
    showInstantSaved('Storefront order saved');
    onDone();
  };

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
                  disabled={index === 0}
                  onClick={() => setOrder((current) => moveItem(current, index, -1))}
                >
                  <IconArrowUp aria-hidden size={20} />
                </ActionIcon>
                <ActionIcon
                  variant="default"
                  size={44}
                  aria-label={`Move ${good.name} down`}
                  disabled={index === order.length - 1}
                  onClick={() => setOrder((current) => moveItem(current, index, 1))}
                >
                  <IconArrowDown aria-hidden size={20} />
                </ActionIcon>
              </Group>
            </Group>
          </Card>
        ))}
      </Stack>
      <Group gap="sm">
        <Button onClick={save}>
          Save order
        </Button>
        <Button variant="default" onClick={onDone}>
          Cancel
        </Button>
      </Group>
    </Stack>
  );
}
