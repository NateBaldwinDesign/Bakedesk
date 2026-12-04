import { AspectRatio, Badge, Card, Image, Stack, Text } from '@mantine/core';
import { Link, useSearchParams, type To } from 'react-router';
import type { PublicGood } from '../logic/storefrontContracts';
import type { GoodAction } from './goodAction';
import { STATUS_COLOR } from '../theme/shopTheme';
import { goodNote, priceLabel } from './goodLabels';
import classes from './Storefront.module.css';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';

/**
 * One good in the storefront grid: square photo, name, a short description, price and a note when it's low, sold out
 * message-only, Coming soon or part of a box (BK-03, SF-R01, BOX-02). The note sits on the photo when there is one.
 * Tapping it opens the good's side panel at `to` (BK-08, SF-R09). Without `to` it can only be looked at (an upcoming drop's goods, BK-02).
 */
export function GoodCard({ good, action = 'order', to }: { good: PublicGood; action?: GoodAction; to?: To }) {
  const note = goodNote(good, good.lookOnly ? 'look_only' : action);
  const badge = (onPhoto: boolean) =>
    note && (
      <Badge
        variant={onPhoto ? 'filled' : 'light'}
        color={note.tone === 'accent' ? undefined : STATUS_COLOR[note.tone]}
        className={onPhoto ? classes.goodBadge : undefined}
      >
        {note.label}
      </Badge>
    );
  const card = (
    <>
      {good.imageUrl && (
        <Card.Section className={classes.goodPhoto}>
          <AspectRatio ratio={1}>
            <Image src={photoAtWidth(good.imageUrl, PHOTO_WIDTH.card)} alt={good.name} loading="lazy" />
          </AspectRatio>
          {badge(true)}
        </Card.Section>
      )}
      <Stack gap={6} mt={good.imageUrl ? 'sm' : 0} className={classes.goodBody}>
        {!good.imageUrl && badge(false)}
        <Text ff="heading" fw={700} className={classes.goodName}>
          {good.name}
        </Text>
        {good.description && (
          <Text size="sm" c="dimmed" lineClamp={2} className={classes.wrap}>
            {good.description}
          </Text>
        )}
        <Text fw={600} className={classes.goodPrice}>
          {priceLabel(good)}
        </Text>
      </Stack>
    </>
  );
  return to ? (
    <Card withBorder padding="md" radius="lg" component={Link} to={to} state={SHEET_STATE} preventScrollReset className={`${classes.goodCard} ${classes.goodButton}`}>
      {card}
    </Card>
  ) : (
    <Card withBorder padding="md" radius="lg" className={classes.goodCard}>
      {card}
    </Card>
  );
}

/** Marks a side panel opened from the page, so closing it can simply go back (and the phone's back gesture closes it). */
export const SHEET_STATE = { sheet: true } as const;

/**
 * Links that open a good's side panel on the storefront (`?good=ID`), keeping the menu's search and filters.
 * Drop goods carry their drop (`&drop=ID`) so the panel adds them to the drop order.
 */
export function useGoodLink() {
  const [params] = useSearchParams();
  return (goodId: string, dropId?: string): To => {
    const next = new URLSearchParams(params);
    next.set('good', goodId);
    if (dropId) next.set('drop', dropId);
    else next.delete('drop');
    return { pathname: '/', search: `?${next.toString()}` };
  };
}
