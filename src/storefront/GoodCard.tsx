import { createContext, useContext, type ReactNode } from 'react';
import { AspectRatio, Badge, Button, Card, Image, Stack, Text } from '@mantine/core';
import { Link, useLocation, useSearchParams, type To } from 'react-router';
import type { PublicGood } from '../logic/storefrontContracts';
import type { GoodAction } from './goodAction';
import { STATUS_COLOR } from '../theme/shopTheme';
import { goodNote, priceLabel, soldOut } from './goodLabels';
import classes from './Storefront.module.css';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';
import { GoodPhotoStandIn } from '../components/GoodPhotoStandIn';
import type { GoodIconKind } from '../logic/goodIcon';

/**
 * One good in the storefront grid: square photo, name, a short description, price and a note when it's low, sold out
 * message-only or Coming soon (BK-03, SF-R01, BOX-02). The note sits on the photo. Without a photo, an icon for its kind
 * (`iconKind`) takes the photo's place (PHOTO-ICON-01).
 * Tapping it opens the good's side panel at `to` (BK-08, SF-R09). Without `to` it can only be looked at.
 * The farmstand (FS-03) passes its own `note` and puts a badge under the price (`children`).
 */
export function GoodCard({
  good,
  iconKind,
  action = 'order',
  to,
  note: noteOverride,
  soldOut: soldOutOverride,
  children,
}: {
  good: PublicGood;
  iconKind: GoodIconKind;
  action?: GoodAction;
  to?: To;
  /** Replaces the usual note on the photo; null shows none. */
  note?: ReturnType<typeof goodNote>;
  /** Farmstand stock is separate from online-order stock. */
  soldOut?: boolean;
  children?: ReactNode;
}) {
  const note = noteOverride === undefined ? goodNote(good, action) : noteOverride;
  const badge = note && (
    <Badge variant="filled" color={STATUS_COLOR[note.tone]} className={classes.goodBadge}>
      {note.label}
    </Badge>
  );
  const faded = soldOutOverride ?? (action === 'sold_out' || soldOut(good));
  const card = (
    <>
      <Card.Section className={classes.goodPhoto}>
        {/* Only the photo fades when sold out; the badge sits beside it so it stays fully opaque (SF-SOLDOUT-01). */}
        <AspectRatio ratio={1} className={faded ? classes.soldOutPhoto : undefined} data-sold-out={faded || undefined}>
          {good.imageUrl ? (
            <Image src={photoAtWidth(good.imageUrl, PHOTO_WIDTH.card)} alt={good.name} loading="lazy" />
          ) : (
            <GoodPhotoStandIn kind={iconKind} iconSize={64} />
          )}
        </AspectRatio>
        {badge}
      </Card.Section>
      <Stack gap={6} mt="sm" className={classes.goodBody}>
        <Text className={classes.goodName}>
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
        {children}
      </Stack>
      {to && (
        // A look-alike button: the whole card is already the link, so this only shows people they can open it.
        <Button component="span" variant="light" size="sm" fullWidth mt="sm" aria-hidden>
          View item
        </Button>
      )}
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

/** Set on the landing page: the shop's address (empty on the shop itself), so its links open the shop (SITE-04). */
export const ShopLinkOrigin = createContext<string | null>(null);

/**
 * Links that open a good's side panel on the storefront (`?good=ID`), keeping the menu's search and filters.
 * Drop goods carry their drop (`&drop=ID`); farmstand goods carry `&farmstand=1` for view-only details.
 */
export function useGoodLink() {
  const [params] = useSearchParams();
  const shopOrigin = useContext(ShopLinkOrigin);
  // The farmstand page and drop pages keep their own address, so closing a good stays there (SITE-01, SITE-02).
  const here = useLocation().pathname;
  const pathname = here === '/farmstand' || here.startsWith('/drops/') ? here : '/';
  return (goodId: string, dropId?: string, inPersonOnly = false): To => {
    // The landing page opens goods on the shop itself, without its own search and filters (SITE-04).
    const next = new URLSearchParams(shopOrigin === null ? params : undefined);
    next.set('good', goodId);
    if (dropId) next.set('drop', dropId);
    else next.delete('drop');
    if (inPersonOnly) next.set('farmstand', '1');
    else next.delete('farmstand');
    if (shopOrigin !== null) return `${shopOrigin}/?${next.toString()}`;
    return { pathname, search: `?${next.toString()}` };
  };
}
