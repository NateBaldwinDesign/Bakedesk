import { AspectRatio, Badge, Card, Image, Stack, Text } from '@mantine/core';
import { Link, type To } from 'react-router';
import type { PublicGood } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { priceLabel, type goodNote } from './goodLabels';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';
import { SHEET_STATE } from './GoodCard';
import { GoodPhotoStandIn } from '../components/GoodPhotoStandIn';
import type { GoodIconKind } from '../logic/goodIcon';
import shared from './Storefront.module.css';
import classes from './SmallGoodCard.module.css';

/**
 * A small good card (FS-DROP-01): a short 4:3 photo over (FS-DROP-03) the name, price and note, for previews that must not compete with
 * the full cards around them. The whole card opens the good's side panel at `to`.
 */
export function SmallGoodCard({
  good,
  iconKind,
  to,
  note,
  soldOut = false,
}: {
  good: PublicGood;
  iconKind: GoodIconKind;
  to: To;
  note?: ReturnType<typeof goodNote>;
  soldOut?: boolean;
}) {
  return (
    <Card withBorder padding="md" radius="md" component={Link} to={to} state={SHEET_STATE} preventScrollReset className={`${shared.goodButton} ${classes.card}`}>
      <Card.Section>
        <AspectRatio ratio={4 / 3} className={soldOut ? shared.soldOutPhoto : undefined} data-sold-out={soldOut || undefined}>
          {good.imageUrl ? (
            <Image src={photoAtWidth(good.imageUrl, PHOTO_WIDTH.thumb)} alt={good.name} loading="lazy" />
          ) : (
            <GoodPhotoStandIn kind={iconKind} iconSize={32} />
          )}
        </AspectRatio>
      </Card.Section>
      <Stack gap={4} mt="sm" className={classes.body}>
        <Text size="sm" fw={600} className={`${shared.wrap} ${classes.name}`}>
          {good.name}
        </Text>
        <Text size="sm" c="dimmed">
          {priceLabel(good)}
        </Text>
        {note && (
          <Badge size="sm" variant="light" color={STATUS_COLOR[note.tone]} className={classes.note}>
            {note.label}
          </Badge>
        )}
      </Stack>
    </Card>
  );
}
