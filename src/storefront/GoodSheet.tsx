/**
 * One good in the side panel (BK-08, SF-R09): photo, price, tags, description, when it's offered (not for a drop's
 * good: the drop hero already gives its dates), how many are left, allergens and ingredient names, then its quantity
 * and note, with "Add to order" fixed at the bottom. A box lists what's in it, with its ingredients below the list;
 * each item opens a preview with Back to box (BOX-03). Loaded only when a customer opens a good, so the
 * form parts stay out of the storefront's first load.
 */
import { useState, type ReactNode } from 'react';
import { Accordion, AspectRatio, Badge, Button, Checkbox, Group, Image, NumberInput, Stack, Text, Textarea, ThemeIcon, Title, UnstyledButton } from '@mantine/core';
import { IconArrowLeft, IconChevronRight, IconGift } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { SidePanel } from '../components/SidePanel';
import { formatCents } from '../components/formatMoney';
import { longDate } from '../components/dates/formatDate';
import type { BoxItem, PublicAddOn, PublicDrop, PublicGood, StorefrontData } from '../logic/storefrontContracts';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';
import { unitPrice } from '../logic/totals';
import { STATUS_COLOR } from '../theme/shopTheme';
import { addOnSoldOut, qtyRules, snapQty, type CartItem } from './cart';
import { goodAction, type GoodAction } from './goodAction';
import { amountLabel, goodNote, iconKindOf, listText, offeredLabel, priceLabel } from './goodLabels';
import { GoodPhotoStandIn } from '../components/GoodPhotoStandIn';
import { goodIconKind } from '../logic/goodIcon';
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

/** The tag names to show, in the good's order, leaving out tags the storefront doesn't list. */
function tagNamesOf(tagIds: readonly string[], data: StorefrontData): string[] {
  const names = new Map(data.tags.map((tag) => [tag.tagId, tag.name]));
  return tagIds.flatMap((tagId) => names.get(tagId) ?? []);
}

/** Free gifts that come with every one ordered (ADDON-02): no tick box, since customers can't take them off. */
function IncludedGifts({ gifts }: { gifts: readonly PublicAddOn[] }) {
  return (
    <Stack gap="xs" component="section" aria-label="Free gift included">
      {gifts.map((gift) => (
        <Group key={gift.addOnId} gap="sm" wrap="nowrap" align="flex-start">
          <ThemeIcon variant="light" size="lg" radius="xl" aria-hidden>
            <IconGift size={20} />
          </ThemeIcon>
          <Stack gap={2} miw={0} flex={1}>
            <Text fw={600} className={classes.wrap}>
              Free gift: {gift.name}
            </Text>
            <Text size="sm" c="dimmed">
              Included with every one you order, on us.
            </Text>
            {gift.description && (
              <Text size="sm" className={classes.prose}>
                {gift.description}
              </Text>
            )}
          </Stack>
          {gift.imageUrl && (
            <Image src={photoAtWidth(gift.imageUrl, PHOTO_WIDTH.thumb)} alt="" w={48} h={48} fit="cover" radius="sm" flex="none" loading="lazy" />
          )}
        </Group>
      ))}
    </Stack>
  );
}

/** The add-ons a good offers, as tick boxes (ADDON-01). Each is charged for every one of the good ordered. */
function AddOnChoices({
  addOns,
  data,
  value,
  onChange,
}: {
  addOns: readonly PublicAddOn[];
  data: StorefrontData;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <Checkbox.Group label="Add-ons (optional)" description="Each add-on is added to every one you order." value={value} onChange={onChange}>
      <Stack gap="md" mt="xs">
        {addOns.map((addOn) => {
          const soldOut = addOnSoldOut(addOn);
          const tags = tagNamesOf(addOn.tagIds, data);
          return (
            <Group key={addOn.addOnId} gap="sm" wrap="nowrap" align="flex-start">
              <Checkbox
                value={addOn.addOnId}
                disabled={soldOut}
                miw={0}
                flex={1}
                label={<span className={classes.wrap}>+ {addOn.name}</span>}
                description={
                  <Stack gap={4} component="span">
                    <span>{soldOut ? 'Sold out' : addOn.price === 0 ? 'Free' : `+${formatCents(addOn.price)} each`}</span>
                    {addOn.description && <span className={classes.prose}>{addOn.description}</span>}
                    {tags.length > 0 && (
                      <Group gap={4} component="span" aria-label={`Tags for ${addOn.name}`}>
                        {tags.map((name) => (
                          <Badge key={name} variant="outline" size="sm" component="span">
                            {name}
                          </Badge>
                        ))}
                      </Group>
                    )}
                  </Stack>
                }
              />
              {addOn.imageUrl && (
                <Image src={photoAtWidth(addOn.imageUrl, PHOTO_WIDTH.thumb)} alt="" w={48} h={48} fit="cover" radius="sm" flex="none" loading="lazy" />
              )}
            </Group>
          );
        })}
      </Stack>
    </Checkbox.Group>
  );
}

function Tags({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null;
  return (
    <Group gap="xs" aria-label="Tags">
      {names.map((name) => (
        <Badge key={name} variant="outline">
          {name}
        </Badge>
      ))}
    </Group>
  );
}

function Ingredients({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null;
  return (
    <Accordion variant="contained">
      <Accordion.Item value="ingredients">
        <Accordion.Control>Ingredients</Accordion.Control>
        <Accordion.Panel>
          <Text className={classes.prose}>{names.join(', ')}</Text>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}

/** What's in a box, one row per good; tapping a row opens its preview (BOX-03). */
function BoxContents({ items, onOpen }: { items: readonly BoxItem[]; onOpen: (goodId: string) => void }) {
  return (
    <Stack gap="xs">
      <Title order={3} size="h5">
        In this box
      </Title>
      {items.map((item) => (
        <UnstyledButton key={item.goodId} className={classes.boxItem} onClick={() => onOpen(item.goodId)}>
          <Group gap="sm" wrap="nowrap">
            {item.imageUrl ? (
              <Image src={photoAtWidth(item.imageUrl, PHOTO_WIDTH.thumb)} alt="" w={56} h={56} fit="cover" radius="md" flex="none" />
            ) : (
              <GoodPhotoStandIn kind={goodIconKind('', item.name)} iconSize={28} w={56} h={56} flex="none" className={classes.thumbStandIn} />
            )}
            <Text fw={600} className={classes.boxItemName}>
              {item.qty} {item.name}
            </Text>
            <IconChevronRight size={20} aria-hidden />
          </Group>
        </UnstyledButton>
      ))}
    </Stack>
  );
}

/** One good from a box, to look at only: no price and nothing to add (BOX-03). */
function BoxItemPreview({ item, data }: { item: BoxItem; data: StorefrontData }) {
  return (
    <Stack gap="md">
      <AspectRatio ratio={4 / 3}>
        {item.imageUrl ? (
          <Image src={item.imageUrl} alt={item.name} radius="md" />
        ) : (
          <GoodPhotoStandIn kind={goodIconKind('', item.name)} iconSize={80} className={classes.panelStandIn} />
        )}
      </AspectRatio>
      <Text c="dimmed">{item.qty} in this box</Text>
      <Tags names={tagNamesOf(item.tagIds, data)} />
      {item.description && <Text className={classes.prose}>{item.description}</Text>}
      <Fact label="Allergens">{item.allergens.trim() || 'None'}</Fact>
      <Ingredients names={item.ingredients} />
    </Stack>
  );
}

/** Why a good can't be added right now (null when it can), and whether the customer may message about it (K5, K15). */
function closedReason(good: PublicGood, paused: boolean, action: GoodAction, dropReason: string | null) {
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
  inPersonOnly?: boolean;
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
  return <GoodPanel key={`${choice.good.goodId}:${choice.inPersonOnly ? 'farmstand' : choice.drop?.dropId ?? 'menu'}`} shopId={shopId} data={data} choice={choice} opened={opened} onClose={onClose} onAdd={onAdd} />;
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
  const { good, drop, inPersonOnly = false } = choice;
  const rules = qtyRules(good);
  const [qty, setQty] = useState<number>(rules.min);
  const [note, setNote] = useState('');
  const [addOnIds, setAddOnIds] = useState<string[]>([]);
  const gifts = good.addOns.filter((addOn) => addOn.included && !addOnSoldOut(addOn));
  const choices = good.addOns.filter((addOn) => !addOn.included);
  const [messaging, setMessaging] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const action: GoodAction = drop ? 'order' : goodAction(good, data.ordering);
  const { reason, canMessage } = inPersonOnly
    ? { reason: 'Available in person only', canMessage: false }
    : closedReason(good, data.shop.paused, action, drop && drop.state !== 'open' ? `Orders open ${longDate(drop.opensOn)}` : null);
  const price = unitPrice(good);
  const badge = inPersonOnly ? null : goodNote(good, action);
  const isBox = good.boxContents.length > 0;
  const addOnsEach = choices.reduce((sum, addOn) => sum + (addOnIds.includes(addOn.addOnId) && !addOnSoldOut(addOn) ? addOn.price : 0), 0);

  const add = () => {
    if (reason) return;
    const chosen = choices.filter((addOn) => addOnIds.includes(addOn.addOnId) && !addOnSoldOut(addOn)).map((addOn) => addOn.addOnId);
    onAdd({ goodId: good.goodId, qty: snapQty(qty, rules), itemNote: good.allowCustomerNotes === true ? note.trim() : '', ...(chosen.length ? { addOnIds: chosen } : {}) }, choice);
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
      {price === null ? 'Add to order' : `Add to order · ${formatCents((price + addOnsEach) * snapQty(qty, rules))}`}
    </Button>
  );

  // The box's quantity and note are kept while a customer looks inside it.
  const preview = good.boxContents.find((item) => item.goodId === previewId);
  if (preview) {
    return (
      <SidePanel
        opened={opened}
        onClose={onClose}
        title={preview.name}
        footer={
          <Button onClick={() => setPreviewId(null)} fullWidth size="lg" variant="default" leftSection={<IconArrowLeft size={20} aria-hidden />}>
            Back to box
          </Button>
        }
      >
        <BoxItemPreview item={preview} data={data} />
      </SidePanel>
    );
  }

  return (
    <SidePanel opened={opened} onClose={onClose} title={good.name} footer={footer}>
      <Stack gap="section">
        <Stack gap="md">
          <AspectRatio ratio={4 / 3}>
            {good.imageUrl ? (
              <Image src={good.imageUrl} alt={good.name} radius="md" />
            ) : (
              <GoodPhotoStandIn kind={iconKindOf(good, data.categories)} iconSize={80} className={classes.panelStandIn} />
            )}
          </AspectRatio>
          <Group gap="sm">
            <Text fw={600} size="lg">
              {priceLabel(good)}
            </Text>
            {badge && (
              <Badge variant="light" color={STATUS_COLOR[badge.tone]}>
                {badge.label}
              </Badge>
            )}
          </Group>
          <Tags names={tagNamesOf(good.tagIds, data)} />
          {good.description && <Text className={classes.prose}>{good.description}</Text>}
          {good.inBoxes.length > 0 && <Fact label="Comes in">{listText(good.inBoxes)}</Fact>}
          {!drop && !inPersonOnly && <Fact label="Available">{offeredLabel(good, data.ordering.today, longDate)}</Fact>}
          <Fact label="Quantity available">{amountLabel(good)}</Fact>
          <Fact label="Allergens">{good.allergens.trim() || 'None'}</Fact>
          {!isBox && <Ingredients names={good.ingredients} />}
        </Stack>
        {isBox && (
          <Stack gap="md">
            <BoxContents items={good.boxContents} onOpen={setPreviewId} />
            <Ingredients names={good.ingredients} />
          </Stack>
        )}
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
            {good.allowCustomerNotes === true && (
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
            {gifts.length > 0 && <IncludedGifts gifts={gifts} />}
            {choices.length > 0 && <AddOnChoices addOns={choices} data={data} value={addOnIds} onChange={setAddOnIds} />}
          </Stack>
        )}
        {messaging && <MessageForm shopId={shopId} goodId={good.goodId} goodName={good.name} />}
      </Stack>
    </SidePanel>
  );
}
