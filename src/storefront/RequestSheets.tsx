/**
 * The good sheet and the request list (plan Section 10.1). Loaded only when a customer taps,
 * so the Drawer and NumberInput stay out of the storefront's first load.
 */
import { useState } from 'react';
import {
  ActionIcon,
  AspectRatio,
  Button,
  Drawer,
  Group,
  Image,
  NumberInput,
  Radio,
  Stack,
  Text,
  Textarea,
} from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { Link } from 'react-router';
import { formatCents } from '../components/formatMoney';
import { longDate } from '../components/dates/formatDate';
import type { PublicDrop, PublicGood } from '../logic/storefrontContracts';
import { unitPrice } from '../logic/totals';
import {
  cartEstimate,
  cartLines,
  changeQty,
  qtyRules,
  removeFromCart,
  snapQty,
  type CartItem,
} from './cart';
import type { GoodAction } from './goodAction';
import { priceLabel } from './goodLabels';
import { MessageForm } from './MessageForm';
import classes from './Storefront.module.css';

const NOTE_MAX = 500;

const choiceLabel = (label: string, priceChange: number) =>
  priceChange === 0 ? label : `${label} (${priceChange > 0 ? '+' : '−'}${formatCents(Math.abs(priceChange))})`;

function GoodForm({
  shopId,
  good,
  paused,
  action,
  addLabel,
  onAdd,
}: {
  shopId: string;
  good: PublicGood;
  paused: boolean;
  action: GoodAction;
  addLabel: string;
  onAdd: (item: CartItem) => void;
}) {
  const rules = qtyRules(good);
  const soldOut = action === 'sold_out' || (rules.max !== null && rules.max < rules.min);
  const [messaging, setMessaging] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [qty, setQty] = useState<number>(rules.min);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);

  const missing = good.options.filter((group) => group.required && !choices[group.name]);
  const price = unitPrice(good, choices);
  const canMessage = action === 'message' && !soldOut;
  const reason = paused ? 'Not taking requests right now' : soldOut ? 'Sold out' : canMessage ? 'Not open for ordering right now' : null;

  const add = () => {
    setTried(true);
    if (missing.length > 0 || reason) return;
    const chosen = Object.fromEntries(Object.entries(choices).filter(([, value]) => value !== ''));
    onAdd({ goodId: good.goodId, choices: chosen, qty: snapQty(qty, rules), itemNote: note.trim() });
  };

  return (
    <Stack gap="md">
      {good.imageUrl && (
        <AspectRatio ratio={4 / 3}>
          <Image src={good.imageUrl} alt={good.name} radius="md" />
        </AspectRatio>
      )}
      <Text fw={600}>{priceLabel(good)}</Text>
      {good.description && <Text className={classes.prose}>{good.description}</Text>}
      {good.allergens && (
        <Text size="sm" className={classes.prose}>
          <Text span fw={600} inherit>
            Allergens:{' '}
          </Text>
          {good.allergens}
        </Text>
      )}
      {good.options.map((group) => (
        <Radio.Group
          key={group.name}
          label={group.name}
          withAsterisk={group.required}
          value={choices[group.name] ?? ''}
          onChange={(value) => setChoices((current) => ({ ...current, [group.name]: value }))}
          error={tried && group.required && !choices[group.name] ? 'Please choose one' : undefined}
        >
          <Stack gap="xs" mt="xs">
            {!group.required && <Radio value="" label="None" />}
            {group.choices.map((choice) => (
              <Radio key={choice.label} value={choice.label} label={choiceLabel(choice.label, choice.priceChange)} />
            ))}
          </Stack>
        </Radio.Group>
      ))}
      {!reason && (
        <NumberInput
          label={good.unitLabel.trim() ? `How many (${good.unitLabel.trim()})` : 'How many'}
          description={rules.step > 1 ? `In steps of ${rules.step}` : undefined}
          min={rules.min}
          max={rules.max ?? undefined}
          step={rules.step}
          allowDecimal={false}
          allowNegative={false}
          value={qty}
          onChange={(value) => setQty(typeof value === 'number' ? value : Number.NaN)}
          onBlur={() => setQty((current) => snapQty(current, rules))}
        />
      )}
      {!reason && (
        <Textarea
          label="Note for the baker (optional)"
          placeholder="For example: “Happy birthday, Sam” on top"
          autosize
          minRows={2}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
      )}
      {reason ? (
        <>
          <Text fw={600} role="status">
            {reason}
          </Text>
          {canMessage &&
            (messaging ? (
              <MessageForm shopId={shopId} goodId={good.goodId} goodName={good.name} />
            ) : (
              <Button onClick={() => setMessaging(true)} fullWidth>
                Message for availability
              </Button>
            ))}
        </>
      ) : (
        <Button onClick={add} fullWidth>
          {price === null ? addLabel : `${addLabel} · ${formatCents(price * snapQty(qty, rules))}`}
        </Button>
      )}
    </Stack>
  );
}

/** A good's details, options, quantity and note, with “Add to request”. */
export function GoodSheet({
  shopId,
  good,
  paused,
  action = 'order',
  addLabel = 'Add to request',
  onClose,
  onAdd,
}: {
  shopId: string;
  good: PublicGood | null;
  paused: boolean;
  /** Order, sold out, or message the baker (BK-03). Drop goods are always ordered. */
  action?: GoodAction;
  /** "Add to order" for a drop's goods (BK-02). */
  addLabel?: string;
  onClose: () => void;
  onAdd: (item: CartItem) => void;
}) {
  return (
    <Drawer opened={good !== null} onClose={onClose} position="bottom" size="90%" title={good?.name}>
      {good && <GoodForm key={good.goodId} shopId={shopId} good={good} paused={paused} action={action} addLabel={addLabel} onAdd={onAdd} />}
    </Drawer>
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
}: {
  opened: boolean;
  cart: CartItem[];
  goods: PublicGood[];
  paused: boolean;
  /** Set for a drop order: it's paid when placed, so the words and the next page differ (BK-02). */
  drop?: PublicDrop | null;
  onClose: () => void;
  onChange: (cart: CartItem[]) => void;
}) {
  const lines = cartLines(cart, goods);
  const estimate = cartEstimate(lines);
  return (
    <Drawer opened={opened} onClose={onClose} position="bottom" size="90%" title={drop ? `Your ${drop.name} order` : 'Your request'}>
      {lines.length === 0 ? (
        <Text c="dimmed">Nothing here yet. Tap a good on the menu to add it.</Text>
      ) : (
        <Stack gap="lg">
          {lines.map((line) => {
            const rules = qtyRules(line.good);
            return (
              <Stack key={line.index} gap="xs" component="section" aria-label={line.name}>
                <Group justify="space-between" wrap="nowrap" align="flex-start">
                  <Stack gap={2}>
                    <Text fw={600} className={classes.wrap}>
                      {line.name}
                    </Text>
                    {line.variant && (
                      <Text size="sm" c="dimmed" className={classes.wrap}>
                        {line.variant}
                      </Text>
                    )}
                    {line.itemNote && (
                      <Text size="sm" className={classes.prose}>
                        Note: {line.itemNote}
                      </Text>
                    )}
                  </Stack>
                  <ActionIcon
                    variant="subtle"
                    aria-label={`Remove ${line.name}`}
                    onClick={() => onChange(removeFromCart(cart, line.index))}
                  >
                    <IconTrash size={20} />
                  </ActionIcon>
                </Group>
                <Group justify="space-between" wrap="nowrap">
                  <NumberInput
                    label="How many"
                    w={140}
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
                  <Text fw={600}>{line.lineTotal === null ? 'Price set by the baker' : formatCents(line.lineTotal)}</Text>
                </Group>
              </Stack>
            );
          })}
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
            <Text c="dimmed">The shop isn’t taking requests right now. Check back soon.</Text>
          ) : (
            <Button component={Link} to={drop ? `/request?drop=${encodeURIComponent(drop.dropId)}` : '/request'} size="lg" fullWidth>
              {drop ? 'Continue' : 'Send request'}
            </Button>
          )}
        </Stack>
      )}
    </Drawer>
  );
}
