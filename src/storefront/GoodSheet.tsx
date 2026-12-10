/**
 * One good in the side panel (BK-08, SF-R09): photo, price, tags, description, when it's offered (not for a drop's
 * good: the drop hero already gives its dates), how many are left, allergens and ingredient names, then its quantity
 * and note, with "Add to order" fixed at the bottom. A box lists what's in it, then its add-ons, quantity and note,
 * with its ingredients last; each item and add-on opens a preview with a Back button (BOX-03, ADDON-03). Loaded only
 * when a customer opens a good, so the form parts stay out of the storefront's first load.
 */
import { useId, useState, type ReactNode } from 'react';
import { Accordion, Badge, Button, Checkbox, Group, Image, NumberInput, Radio, Stack, Text, Textarea, Title, UnstyledButton } from '@mantine/core';
import { IconArrowLeft, IconChevronRight, IconGift, IconPlus } from '@tabler/icons-react';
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
import { GoodPhotoGallery } from '../components/GoodPhotoGallery';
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

/** The price line under an add-on's name. */
function addOnPriceText(addOn: PublicAddOn): string {
  if (addOnSoldOut(addOn)) return 'Sold out';
  return addOn.price === 0 ? 'Free' : `+${formatCents(addOn.price)} each`;
}

/** One add-on, drawn like a box item but set in behind a plus so it reads as an extra, not part of the good (ADDON-03). */
function AddOnRow({ addOn, onOpen, priced, children }: { addOn: PublicAddOn; onOpen: (addOnId: string) => void; priced: boolean; children?: ReactNode }) {
  return (
    <Group gap="xs" wrap="nowrap">
      <IconPlus size={20} aria-hidden className={classes.addOnPlus} />
      {children}
      <UnstyledButton className={classes.boxItem} flex={1} miw={0} onClick={() => onOpen(addOn.addOnId)}>
        <Group gap="sm" wrap="nowrap">
          {addOn.imageUrl ? (
            <Image src={photoAtWidth(addOn.imageUrl, PHOTO_WIDTH.thumb)} alt="" w={56} h={56} fit="cover" radius="md" flex="none" loading="lazy" />
          ) : (
            <GoodPhotoStandIn kind={goodIconKind('', addOn.name)} iconSize={28} w={56} h={56} flex="none" className={classes.thumbStandIn} />
          )}
          <Stack gap={0} className={classes.boxItemName}>
            <Text fw={600} inherit className={classes.goodTitle}>
              {addOn.name}
            </Text>
            {priced && (
              <Text size="sm" c="dimmed">
                {addOnPriceText(addOn)}
              </Text>
            )}
          </Stack>
          <IconChevronRight size={20} aria-hidden />
        </Group>
      </UnstyledButton>
    </Group>
  );
}

/** Free gifts that come with every one ordered (ADDON-02): no tick box, since customers can't take them off. */
function IncludedGifts({ gifts, onOpen }: { gifts: readonly PublicAddOn[]; onOpen: (addOnId: string) => void }) {
  const headingId = useId();
  return (
    <Stack gap="xs" component="section" aria-labelledby={headingId}>
      <Group gap="xs">
        <Title order={3} size="h5" id={headingId}>
          {gifts.length > 1 ? 'Add-ons' : 'Add-on'}
        </Title>
        <Badge variant="light" leftSection={<IconGift size={14} aria-hidden />}>
          Free
        </Badge>
      </Group>
      {gifts.map((gift) => (
        <AddOnRow key={gift.addOnId} addOn={gift} onOpen={onOpen} priced={false} />
      ))}
    </Stack>
  );
}

/** The add-ons a good offers, each with a tick box (ADDON-01). Each is charged for every one of the good ordered. */
function AddOnChoices({
  addOns,
  value,
  onChange,
  onOpen,
}: {
  addOns: readonly PublicAddOn[];
  value: string[];
  onChange: (ids: string[]) => void;
  onOpen: (addOnId: string) => void;
}) {
  return (
    <Checkbox.Group
      label={
        <Title order={3} size="h5" component="span">
          Add-ons (optional)
        </Title>
      }
      description="Each add-on is added to every one you order."
      value={value}
      onChange={onChange}
    >
      <Stack gap="xs" mt="xs">
        {addOns.map((addOn) => (
          <AddOnRow key={addOn.addOnId} addOn={addOn} onOpen={onOpen} priced>
            <Checkbox value={addOn.addOnId} disabled={addOnSoldOut(addOn)} aria-label={`${addOn.name}, ${addOnPriceText(addOn)}`} />
          </AddOnRow>
        ))}
      </Stack>
    </Checkbox.Group>
  );
}

/** One add-on to look at only: its photo, price, tags and description; choosing stays on the good. */
function AddOnPreview({ addOn, data }: { addOn: PublicAddOn; data: StorefrontData }) {
  return (
    <Stack gap="md">
      <GoodPhotoGallery name={addOn.name} urls={addOn.imageUrls ?? (addOn.imageUrl ? [addOn.imageUrl] : [])} kind={goodIconKind('', addOn.name)} />
      <Text fw={600} size="lg">
        {addOn.included ? 'Free gift, included with every one' : addOnPriceText(addOn)}
      </Text>
      <Tags names={tagNamesOf(addOn.tagIds, data)} />
      {addOn.description && <Text className={classes.prose}>{addOn.description}</Text>}
    </Stack>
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
            <Text fw={600} className={`${classes.boxItemName} ${classes.goodTitle}`}>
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
      <GoodPhotoGallery name={item.name} urls={item.imageUrls ?? (item.imageUrl ? [item.imageUrl] : [])} kind={goodIconKind('', item.name)} />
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
  const [option, setOption] = useState('');
  const options = good.options ?? [];
  const optionMissing = options.length > 0 && !options.includes(option);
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
    if (reason || optionMissing) return;
    const chosen = choices.filter((addOn) => addOnIds.includes(addOn.addOnId) && !addOnSoldOut(addOn)).map((addOn) => addOn.addOnId);
    onAdd({ goodId: good.goodId, qty: snapQty(qty, rules), itemNote: good.allowCustomerNotes === true ? note.trim() : '', ...(options.length ? { option } : {}), ...(chosen.length ? { addOnIds: chosen } : {}) }, choice);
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
    <Button onClick={add} fullWidth size="lg" disabled={optionMissing}>
      {price === null ? 'Add to order' : `Add to order · ${formatCents((price + addOnsEach) * snapQty(qty, rules))}`}
    </Button>
  );

  // The box's quantity and note are kept while a customer looks inside it.
  const backLabel = isBox ? 'Back to box' : `Back to ${good.name}`;
  const addOnPreview = good.addOns.find((addOn) => addOn.addOnId === previewId);
  if (addOnPreview) {
    return (
      <SidePanel
        opened={opened}
        onClose={onClose}
        title={<span className={classes.goodTitle}>{addOnPreview.name}</span>}
        footer={
          <Button onClick={() => setPreviewId(null)} fullWidth size="lg" variant="default" leftSection={<IconArrowLeft size={20} aria-hidden />}>
            {backLabel}
          </Button>
        }
      >
        <AddOnPreview addOn={addOnPreview} data={data} />
      </SidePanel>
    );
  }
  const preview = good.boxContents.find((item) => item.goodId === previewId);
  if (preview) {
    return (
      <SidePanel
        opened={opened}
        onClose={onClose}
        title={<span className={classes.goodTitle}>{preview.name}</span>}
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

  const addOnSections = (gifts.length > 0 || choices.length > 0) && (
    <>
      {gifts.length > 0 && <IncludedGifts gifts={gifts} onOpen={setPreviewId} />}
      {choices.length > 0 && <AddOnChoices addOns={choices} value={addOnIds} onChange={setAddOnIds} onOpen={setPreviewId} />}
    </>
  );

  return (
    <SidePanel opened={opened} onClose={onClose} title={<span className={classes.goodTitle}>{good.name}</span>} footer={footer}>
      <Stack gap="section">
        <Stack gap="md">
          <GoodPhotoGallery name={good.name} urls={good.imageUrls ?? (good.imageUrl ? [good.imageUrl] : [])} kind={iconKindOf(good, data.categories)} />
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
            {!reason && addOnSections}
          </Stack>
        )}
        {(!reason || isBox) && (
          <Stack gap="md">
            {!reason && (
              <>
                {options.length > 0 && (
                  <Radio.Group label="Options" description="Choose one." required value={option} onChange={setOption}>
                    <Stack gap="xs" mt="xs">
                      {options.map((label) => <Radio key={label} value={label} label={label} />)}
                    </Stack>
                  </Radio.Group>
                )}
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
                {!isBox && addOnSections}
              </>
            )}
            {isBox && <Ingredients names={good.ingredients} />}
          </Stack>
        )}
        {messaging && <MessageForm shopId={shopId} goodId={good.goodId} goodName={good.name} />}
      </Stack>
    </SidePanel>
  );
}
