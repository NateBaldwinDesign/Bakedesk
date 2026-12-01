import { AspectRatio, Badge, Card, Image, Stack, Text } from '@mantine/core';
import type { PublicGood } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { priceLabel, stockLabel } from './goodLabels';
import classes from './Storefront.module.css';

/** One good in the storefront grid: photo, name, price and a stock note. */
export function GoodCard({ good }: { good: PublicGood }) {
  const stock = stockLabel(good);
  return (
    <Card withBorder padding="sm" component="article" aria-label={good.name}>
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
          <Badge variant="light" color={good.stockLeft === 0 ? STATUS_COLOR.error : STATUS_COLOR.warning}>
            {stock}
          </Badge>
        )}
      </Stack>
    </Card>
  );
}
