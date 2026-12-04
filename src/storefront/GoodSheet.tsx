/**
 * One good in the side panel (BK-08, SF-R09): photo, price, tags, description, when it's offered, how many are left,
 * allergens and ingredient names, then its quantity and note, with "Add to order" fixed at the bottom. Loaded only
 * when a customer opens a good, so the form parts stay out of the storefront's first load.
 */
import { useState, type ReactNode } from 'react';
import { Accordion, AspectRatio, Badge, Button, Group, Image, NumberInput, Stack, Text, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { SidePanel } from '../components/SidePanel';
import { formatCents } from '../components/formatMoney';
import { longDate } from '../components/dates/formatDate';
import type { PublicDrop, PublicGood, StorefrontData } from '../logic/storefrontContracts';
import { unitPrice } from '../logic/totals';
import { STATUS_COLOR } from '../theme/shopTheme';
import { qtyRules, snapQty, type CartItem } from './cart';
import { goodAction, type GoodAction } from './goodAction';
import { amountLabel, goodNote, listText, offeredLabel, priceLabel } from './goodLabels';
import { MessageForm } from './MessageForm';
import classes from './Storefront.module.css';

const NOTE_MAX = 500;

/** A labelled line of facts, like “Allergens: wheat, eggs”. Left out when there's nothing to say. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === '') return null;
  return (
    <Text className={classes.prose}>
      <Text span fw={600} inherit>
        {label}:{' '}
      </Text>
      {children}
    </Text>
  );
}

/** Why a good can't be added right now (null when it can), and whether the customer may message about it (K5, K15, BOX-02). */
function closedReason(good: PublicGood, paused: boolean, action: GoodAction, dropReason: string | null) {
  if (action === 'look_only') {
    return { reason: good.inBoxes.length > 0 ? `Only sold in the ${listText(good.inBoxes)}` : 'Only sold in a box', canMessage: false };
  }
  const rules = qtyRules(good);
  const soldOut = action === 'sold_out' || (rules.max !== null && rules.max < rules.min);
  const canMessage = action === 'message' && !soldOut && dropReason === null;
  const reason = paused
    ? 'Not taking orders right now'
    : (dropReason ?? (soldOut ? 'Sold out' : canMessage ? 'Not open for ordering right now' : null));
  return { reason, canMessage };
}

/** What the side panel shows for one good. `drop` is set when it is a drop's good, added to that drop's order. */
export interface GoodChoice {
  good: PublicGood;
  drop: PublicDrop | null;
}

/**
 * The good's side panel. `choice` is null when the good isn't on the menu (an old or mistyped link), and the panel
 * says so. Adding calls `onAdd`, which puts the good in the cart (or the drop's order) and closes the panel.
 */
export function GoodSheet({
  shopId,
  data,
  choice,
  opened,
  onClose,
  onAdd,
}: {
  shopId: string;
  data: StorefrontData;
  choice: GoodChoice | null;
  opened: boolean;
  onClose: () => void;
  onAdd: (item: CartItem, choice: GoodChoice) => void;
}) {
  if (!choice) {
    return (
      <SidePanel opened={opened} onClose={onClose} title="We couldn’t find that good">
        <Text className={classes.prose}>It may have come off the menu. The menu shows everything you can order now.</Text>
      </SidePanel>
    );
  }
  return <GoodPanel key={choice.good.goodId} shopId={shopId} data={data} choice={choice} opened={opened} onClose={onClose} onAdd={onAdd} />;
}

function GoodPanel({
  shopId,
  data,
  choice,
  opened,
  onClose,
  onAdd,
}: {
  shopId: string;
  data: StorefrontData;
  choice: GoodChoice;
  opened: boolean;
  onClose: () => void;
  onAdd: (item: CartItem, choice: GoodChoice) => void;
}) {
  const { good, drop } = choice;
  const rules = qtyRules(good);
  const [qty, setQty] = useState<number>(rules.min);
  const [note, setNote] = useState('');
  const [messaging, setMessaging] = useState(false);

  const action: GoodAction = good.lookOnly ? 'look_only' : drop ? 'order' : goodAction(good, data.ordering);
  const { reason, canMessage } = closedReason(good, data.shop.paused, action, drop && drop.state !== 'open' ? `Orders open ${longDate(drop.opensOn)}` : null);
  const price = unitPrice(good);
  const badge = goodNote(good, action);
  const tagNames = new Map(data.tags.map((tag) => [tag.tagId, tag.name]));
  const tags = good.tagIds.flatMap((tagId) => tagNames.get(tagId) ?? []);
  const offered = drop
    ? `Pickup ${longDate(drop.pickupDate)}. ${drop.state === 'open' ? `Order by ${longDate(drop.closesOn)}` : `Orders open ${longDate(drop.opensOn)}`}.`
    : offeredLabel(good, data.ordering.today, longDate);

  const add = () => {
    if (reason) return;
    onAdd({ goodId: good.goodId, qty: snapQty(qty, rules), itemNote: note.trim() }, choice);
    notifications.show({ message: `Added ${good.name} to your ${drop ? 'order' : 'cart'}.` });
  };

  const footer = reason ? (
    <Stack gap="sm">
      <Text fw={600} role="status">
        {reason}
      </Text>
      {canMessage && !messaging && (
        <Button onClick={() => setMessaging(true)} fullWidth size="lg">
          Message for availability
        </Button>
      )}
    </Stack>
  ) : (
    <Button onClick={add} fullWidth size="lg">
      {price === null ? 'Add to order' : `Add to order · ${formatCents(price * snapQty(qty, rules))}`}
    </Button>
  );

  return (
    <SidePanel opened={opened} onClose={onClose} title={good.name} footer={footer}>
      <Stack gap="section">
        <Stack gap="md">
          {good.imageUrl && (
            <AspectRatio ratio={4 / 3}>
              <Image src={good.imageUrl} alt={good.name} radius="md" />
            </AspectRatio>
          )}
          <Group gap="sm">
            <Text fw={600} size="lg">
              {priceLabel(good)}
            </Text>
            {badge && (
              <Badge variant="light" color={badge.tone === 'accent' ? undefined : STATUS_COLOR[badge.tone]}>
                {badge.label}
              </Badge>
            )}
          </Group>
          {tags.length > 0 && (
            <Group gap="xs" aria-label="Tags">
              {tags.map((name) => (
                <Badge key={name} variant="outline">
                  {name}
                </Badge>
              ))}
            </Group>
          )}
          {good.description && <Text className={classes.prose}>{good.description}</Text>}
          {good.boxContents.length > 0 && (
            <Fact label="In this box">{good.boxContents.map((item) => `${item.qty} ${item.name}`).join(', ')}</Fact>
          )}
          {good.inBoxes.length > 0 && <Fact label="Comes in">{listText(good.inBoxes)}</Fact>}
          {!good.lookOnly && <Fact label={drop ? drop.name : 'Available'}>{offered}</Fact>}
          {!good.lookOnly && <Fact label="Quantity available">{amountLabel(good)}</Fact>}
          <Fact label="Allergens">{good.allergens.trim() || 'None'}</Fact>
          {good.ingredients.length > 0 && (
            <Accordion variant="contained">
              <Accordion.Item value="ingredients">
                <Accordion.Control>Ingredients</Accordion.Control>
                <Accordion.Panel>
                  <Text className={classes.prose}>{good.ingredients.join(', ')}</Text>
                </Accordion.Panel>
              </Accordion.Item>
            </Accordion>
          )}
        </Stack>
        {!reason && (
          <Stack gap="md">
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
            <Textarea
              label="Note for the baker (optional)"
              placeholder="For example: “Happy birthday, Sam” on top"
              autosize
              minRows={2}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.currentTarget.value)}
            />
          </Stack>
        )}
        {messaging && <MessageForm shopId={shopId} goodId={good.goodId} goodName={good.name} />}
      </Stack>
    </SidePanel>
  );
}
