import { AspectRatio, Badge, Card, Image, Stack, Text } from '@mantine/core';
import { Link } from 'react-router';
import type { PublicGood } from '../logic/storefrontContracts';
import type { GoodAction } from './goodAction';
import { STATUS_COLOR } from '../theme/shopTheme';
import { priceLabel, stockLabel } from './goodLabels';
import classes from './Storefront.module.css';

/**
 * One good in the storefront grid: photo, name, price and a note when it's low, sold out or message-only (BK-03).
 * Tapping it opens the good's own page at `to` (BK-08). Without `to` it can only be looked at (an upcoming drop's goods, BK-02).
 */
export function GoodCard({ good, action = 'order', to }: { good: PublicGood; action?: GoodAction; to?: string }) {
  const stock = action === 'sold_out' ? 'Sold out' : action === 'message' ? 'Message for availability' : stockLabel(good);
  const tone = action === 'message' ? STATUS_COLOR.info : action === 'sold_out' || good.stockLeft === 0 ? STATUS_COLOR.error : STATUS_COLOR.warning;
  const card = (
    <>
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
    </>
  );
  return to ? (
    <Card withBorder padding="sm" component={Link} to={to} className={classes.goodButton}>
      {card}
    </Card>
  ) : (
    <Card withBorder padding="sm">
      {card}
    </Card>
  );
}

/** The good page's address; drop goods carry their drop so the page adds them to the drop order. */
export const goodPath = (goodId: string, dropId?: string) =>
  `/good/${encodeURIComponent(goodId)}${dropId ? `?drop=${encodeURIComponent(dropId)}` : ''}`;
