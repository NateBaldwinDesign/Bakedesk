import { lazy, Suspense, useLayoutEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Affix, Box, Button, getDefaultZIndex, Group, Stack, Text, Transition } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { Link } from 'react-router';
import type { StorefrontData } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { formatCents } from '../components/formatMoney';
import { cartDrop, cartEstimate, cartLines, type CartItem } from './cart';
import { cartAnalytics } from './cartAnalytics';
import { trackEcommerce } from '../analytics';
import classes from './Storefront.module.css';

const CartSheet = lazy(() => import('./RequestSheets').then((module) => ({ default: module.CartSheet })));
const CancelConfirm = lazy(() => import('./RequestSheets').then((module) => ({ default: module.CancelConfirm })));

type SetCart = Dispatch<SetStateAction<CartItem[]>>;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** “2 items · about $40.00”: a request's total is an estimate, a drop order's is the price. */
export function barSummary(count: number, total: number, estimate: boolean) {
  return [plural(count, 'item'), ...(total > 0 ? [`${estimate ? 'about ' : ''}${formatCents(total)}`] : [])].join(' · ');
}

interface Row {
  kind: 'request' | 'drop';
  title: string;
  summary: string;
  noun: 'cart' | 'order';
  submit: { label: string; to: string } | null;
}

function BarRow({ row, onView, onCancel }: { row: Row; onView: () => void; onCancel: () => void }) {
  return (
    <div role="group" aria-label={row.title} className={`${classes.requestRow} ${classes.inner}`}>
      <Group justify="space-between" wrap="nowrap" gap="sm" className={classes.requestSummary}>
        <div>
          <Text fw={700}>{row.title}</Text>
          <Text size="sm" c="dimmed">
            {row.summary}
          </Text>
        </div>
        <Button variant="subtle" color={STATUS_COLOR.error} size="lg" onClick={onCancel} aria-label="Cancel your order">
          Cancel
        </Button>
      </Group>
      <Group grow gap="sm" className={classes.requestActions}>
        <Button variant="default" size="lg" onClick={onView}>
          View {row.noun}
        </Button>
        {row.submit && (
          <Button component={Link} to={row.submit.to} size="lg">
            {row.submit.label}
          </Button>
        )}
      </Group>
    </div>
  );
}

/**
 * The request bar (BK-09): a full-width bar fixed to the bottom of the storefront while the request or a
 * drop order has items. It slides up into view (Mantine Affix with the slide-up Transition). The drop order's row
 * sits above the request's. A spacer the bar's height keeps it from covering the end of the page.
 */
export function RequestBar({
  data,
  cart,
  onCartChange,
  dropCart,
  onDropCartChange,
}: {
  data: StorefrontData;
  cart: CartItem[];
  onCartChange: SetCart;
  dropCart: CartItem[];
  onDropCartChange: SetCart;
}) {
  const [open, setOpen] = useState<Row['kind'] | null>(null);
  const [cancelling, setCancelling] = useState<Row | null>(null);
  const { ref, height } = useElementSize({ box: 'border-box' });
  const paused = data.shop.paused;
  const estimate = cartEstimate(cartLines(cart, data.goods));
  const orderDrop = cartDrop(data.drops ?? [], dropCart);
  const dropEstimate = cartEstimate(orderDrop?.state === 'open' ? cartLines(dropCart, orderDrop.goods) : []);

  const rows: Row[] = [
    ...(orderDrop && dropEstimate.count > 0
      ? [
          {
            kind: 'drop' as const,
            title: `Your ${orderDrop.name} order`,
            summary: barSummary(dropEstimate.count, dropEstimate.total, false),
            noun: 'order' as const,
            submit: paused ? null : { label: 'Place order', to: `/request?drop=${encodeURIComponent(orderDrop.dropId)}` },
          },
        ]
      : []),
    ...(estimate.count > 0
      ? [
          {
            kind: 'request' as const,
            title: 'Your cart',
            summary: barSummary(estimate.count, estimate.total, true),
            noun: 'cart' as const,
            submit: paused ? null : { label: 'Submit order', to: '/request' },
          },
        ]
      : []),
  ];

  // Keep the last rows while the bar slides away, so it doesn't go blank on the way out.
  const rowsKey = JSON.stringify(rows);
  const [shown, setShown] = useState({ key: rowsKey, rows });
  if (rows.length > 0 && rowsKey !== shown.key) setShown({ key: rowsKey, rows });

  const hasRows = rows.length > 0;
  useLayoutEffect(() => {
    if (!hasRows) return;
    document.documentElement.style.setProperty('--bd-cart-bar-height', `${height}px`);
    return () => {
      document.documentElement.style.removeProperty('--bd-cart-bar-height');
    };
  }, [height, hasRows]);

  const empty = (kind: Row['kind']) => {
    const removed = kind === 'drop' ? cartAnalytics(dropCart, orderDrop?.goods ?? []) : cartAnalytics(cart, data.goods);
    trackEcommerce('remove_from_cart', removed, { removed_by: 'cancel_order' });
    if (kind === 'drop') onDropCartChange([]);
    else onCartChange([]);
  };

  return (
    <>
      {rows.length > 0 && <Box h={height} className={classes.requestSpace} aria-hidden />}
      <Affix position={{ bottom: 0, left: 0, right: 0 }} zIndex={getDefaultZIndex('app')}>
        <Transition transition="slide-up" mounted={rows.length > 0}>
          {(transitionStyles) => (
            <Box ref={ref} component="section" aria-label="Your cart and orders" className={classes.requestBar} style={transitionStyles}>
              <Stack gap={0} w="100%">
                {shown.rows.map((row) => (
                  <BarRow key={row.kind} row={row} onView={() => setOpen(row.kind)} onCancel={() => setCancelling(row)} />
                ))}
              </Stack>
            </Box>
          )}
        </Transition>
      </Affix>
      <Suspense fallback={null}>
        {cancelling && (
          <CancelConfirm
            noun={cancelling.noun}
            onKeep={() => setCancelling(null)}
            onCancel={() => {
              empty(cancelling.kind);
              setCancelling(null);
              setOpen(null);
            }}
          />
        )}
        {open === 'request' && (
          <CartSheet
            opened
            cart={cart}
            goods={data.goods}
            paused={paused}
            onClose={() => setOpen(null)}
            onChange={onCartChange}
            onCancel={() => setCancelling(rows.find((row) => row.kind === 'request') ?? null)}
          />
        )}
        {open === 'drop' && orderDrop && (
          <CartSheet
            opened
            cart={dropCart}
            goods={orderDrop.goods}
            paused={paused}
            drop={orderDrop}
            onClose={() => setOpen(null)}
            onChange={onDropCartChange}
            onCancel={() => setCancelling(rows.find((row) => row.kind === 'drop') ?? null)}
          />
        )}
      </Suspense>
    </>
  );
}
