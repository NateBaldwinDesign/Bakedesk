import { AspectRatio, Badge, Card, Image, Stack, Text } from '@mantine/core';
import type { PublicGood } from '../logic/storefrontContracts';
import type { GoodAction } from './goodAction';
import { STATUS_COLOR } from '../theme/shopTheme';
import { priceLabel, stockLabel } from './goodLabels';
import classes from './Storefront.module.css';

/**
 * One good in the storefront grid: photo, name, price and a note when it's low, sold out or message-only (BK-03). Tapping it opens the good sheet.
 * Without `onOpen` it can only be looked at (an upcoming drop's goods, BK-02).
 */
export function GoodCard({ good, action = 'order', onOpen }: { good: PublicGood; action?: GoodAction; onOpen?: (good: PublicGood) => void }) {
  const stock = action === 'sold_out' ? 'Sold out' : action === 'message' ? 'Message for availability' : stockLabel(good);
  const tone = action === 'message' ? STATUS_COLOR.info : action === 'sold_out' || good.stockLeft === 0 ? STATUS_COLOR.error : STATUS_COLOR.warning;
  const tap = onOpen ? { component: 'button' as const, type: 'button' as const, className: classes.goodButton, onClick: () => onOpen(good) } : {};
  return (
    <Card withBorder padding="sm" {...tap}>
      {good.imageUrl && (
        <Card.Section>
          <AspectRatio ratio={4 / 3}>
            <Image src={good.imageUrl} alt={good.name} loading="lazy" />
          </AspectRatio>
        </Card.Section>
      )}
      <Stack gap={4} mt={good.imageUrl ? 'sm' : 0}>
        <Text fw={600} className={classes.wrap}>
          {good.name}
        </Text>
        <Text size="sm" c="dimmed">
          {priceLabel(good)}
        </Text>
        {stock && (
          <Badge variant="light" color={tone}>
            {stock}
          </Badge>
        )}
      </Stack>
    </Card>
  );
}
