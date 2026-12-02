/**
 * The request list (plan Section 10.1). Loaded only when a customer opens it,
 * so the Drawer, Modal and NumberInput stay out of the storefront's first load. Goods open on their own page (BK-08).
 */
import {
  ActionIcon,
  Button,
  Divider,
  Drawer,
  Group,
  Image,
  Modal,
  NumberInput,
  Stack,
  Text,
} from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { Link } from 'react-router';
import { formatCents } from '../components/formatMoney';
import { longDate } from '../components/dates/formatDate';
import type { PublicDrop, PublicGood } from '../logic/storefrontContracts';
import {
  cartEstimate,
  cartLines,
  changeQty,
  qtyRules,
  removeFromCart,
  snapQty,
  type CartItem,
} from './cart';
import { STATUS_COLOR } from '../theme/shopTheme';
import classes from './Storefront.module.css';

/** Asks before Cancel order (on the request bar or in the cart) empties a cart (BK-09). */
export function CancelConfirm({ noun, onKeep, onCancel }: { noun: 'cart' | 'order'; onKeep: () => void; onCancel: () => void }) {
  return (
    <Modal opened onClose={onKeep} title="Cancel your order?" centered>
      <Stack gap="md">
        <Text>This removes everything from your {noun}. You can’t undo this.</Text>
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onKeep}>
            Keep it
          </Button>
          <Button color={STATUS_COLOR.error} onClick={onCancel}>
            Yes, cancel it
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/** The customer's request (or drop order): each item with its quantity, and the estimated total. */
export function CartSheet({
  opened,
  cart,
  goods,
  paused,
  drop = null,
  onClose,
  onChange,
  onCancel,
}: {
  opened: boolean;
  cart: CartItem[];
  goods: PublicGood[];
  paused: boolean;
  /** Set for a drop order: it's paid when placed, so the words and the next page differ (BK-02). */
  drop?: PublicDrop | null;
  onClose: () => void;
  onChange: (cart: CartItem[]) => void;
  /** Cancel order: the caller asks first, then empties the cart. */
  onCancel?: () => void;
}) {
  const lines = cartLines(cart, goods);
  const estimate = cartEstimate(lines);
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="bottom"
      size="90%"
      padding="xl"
      title={drop ? `Your ${drop.name} order` : 'Your cart'}
      classNames={{ title: classes.sheetTitle }}
    >
      {lines.length === 0 ? (
        <Text c="dimmed">Nothing here yet. Tap a good on the menu to add it.</Text>
      ) : (
        <Stack gap="lg">
          <Stack gap={0} component="ul" className={classes.cartList}>
            {lines.map((line, position) => {
              const rules = qtyRules(line.good);
              return (
                <li key={line.index} aria-label={line.name}>
                  {position > 0 && <Divider />}
                  <Group gap="sm" wrap="nowrap" align="center" py="sm">
                    {line.good.imageUrl && (
                      <Image src={line.good.imageUrl} alt="" w={56} h={56} fit="cover" radius="sm" flex="none" loading="lazy" />
                    )}
                    <Stack gap={2} miw={0} flex={1}>
                      <Text fw={600} className={classes.wrap}>
                        {line.name}
                      </Text>
                      {line.variant && (
                        <Text size="sm" c="dimmed" className={classes.wrap}>
                          {line.variant}
                        </Text>
                      )}
                      {line.itemNote && (
                        <Text size="sm" c="dimmed" className={classes.prose}>
                          Note: {line.itemNote}
                        </Text>
                      )}
                      <Text size="sm" fw={600}>
                        {line.lineTotal === null ? 'Price set by the baker' : formatCents(line.lineTotal)}
                      </Text>
                    </Stack>
                    <NumberInput
                      label="Qty"
                      size="xs"
                      w={84}
                      flex="none"
                      min={rules.min}
                      max={rules.max ?? undefined}
                      step={rules.step}
                      allowDecimal={false}
                      allowNegative={false}
                      value={line.qty}
                      onChange={(value) => {
                        if (typeof value === 'number' && value >= rules.min) onChange(changeQty(cart, line.index, snapQty(value, rules)));
                      }}
                    />
                    <ActionIcon
                      variant="subtle"
                      flex="none"
                      aria-label={`Remove ${line.name}`}
                      onClick={() => onChange(removeFromCart(cart, line.index))}
                    >
                      <IconTrash size={20} />
                    </ActionIcon>
                  </Group>
                </li>
              );
            })}
          </Stack>
          <Divider />
          <Stack gap={4}>
            <Group justify="space-between">
              <Text fw={700}>{drop ? 'Total' : 'Estimated total'}</Text>
              <Text fw={700}>{formatCents(estimate.total)}</Text>
            </Group>
            <Text size="sm" c="dimmed">
              {drop
                ? `Pickup ${longDate(drop.pickupDate)}. You pay when you place the order.`
                : `${estimate.needsBaker ? 'Some items are priced by the baker. ' : ''}This is an estimate. The baker confirms the final price when they send your invoice.`}
            </Text>
          </Stack>
          {paused ? (
            <Text c="dimmed">The shop isn’t taking orders right now. Check back soon.</Text>
          ) : (
            <Button component={Link} to={drop ? `/request?drop=${encodeURIComponent(drop.dropId)}` : '/request'} size="lg" fullWidth>
              {drop ? 'Continue' : 'Submit order'}
            </Button>
          )}
          {onCancel && (
            <Button variant="subtle" color={STATUS_COLOR.error} size="lg" fullWidth onClick={onCancel}>
              Cancel order
            </Button>
          )}
        </Stack>
      )}
    </Drawer>
  );
}
