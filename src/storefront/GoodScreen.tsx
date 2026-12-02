/**
 * One good on its own page (BK-08, D-088): photo, price, tags, description, when it's offered, how many are left,
 * allergens and ingredient names, then its options, quantity and note with “Add to order”. Loaded only when a
 * customer opens a good, so the form parts stay out of the storefront's first load.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Anchor, AspectRatio, Badge, Button, Divider, Group, Image, NumberInput, Radio, Stack, Text, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError } from '../api/client';
import { APP_NAME, SHOP_ID } from '../config';
import { NotSetUp } from '../components/NotSetUp';
import { StandalonePage } from '../components/StandalonePage';
import { formatCents } from '../components/formatMoney';
import { longDate } from '../components/dates/formatDate';
import { useShopIcon } from '../components/useShopIcon';
import type { PublicDrop, PublicGood, StorefrontData } from '../logic/storefrontContracts';
import { unitPrice } from '../logic/totals';
import { STATUS_COLOR } from '../theme/shopTheme';
import { addToCart, addToDropCart, qtyRules, snapQty, type CartItem } from './cart';
import { goodAction, type GoodAction } from './goodAction';
import { amountLabel, offeredLabel, priceLabel, stockLabel } from './goodLabels';
import { MessageForm } from './MessageForm';
import { RequestBar } from './RequestBar';
import { StorefrontFooter } from './Storefront';
import { useStorefront } from './storefrontApi';
import { useCart } from './useCart';
import classes from './Storefront.module.css';

const NOTE_MAX = 500;

const choiceLabel = (label: string, priceChange: number) =>
  priceChange === 0 ? label : `${label} (${priceChange > 0 ? '+' : '−'}${formatCents(Math.abs(priceChange))})`;

/** Options, quantity and note, with the Add button, or the reason it can't be ordered (K5, K15). */
export function GoodForm({
  shopId,
  good,
  paused,
  action,
  addLabel,
  closedReason = null,
  onAdd,
}: {
  shopId: string;
  good: PublicGood;
  paused: boolean;
  action: GoodAction;
  addLabel: string;
  /** Set when the good can't be ordered for another reason, like a drop that hasn't opened yet. */
  closedReason?: string | null;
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
  const canMessage = action === 'message' && !soldOut && closedReason === null;
  const reason = paused
    ? 'Not taking orders right now'
    : (closedReason ?? (soldOut ? 'Sold out' : canMessage ? 'Not open for ordering right now' : null));

  const add = () => {
    setTried(true);
    if (missing.length > 0 || reason) return;
    const chosen = Object.fromEntries(Object.entries(choices).filter(([, value]) => value !== ''));
    onAdd({ goodId: good.goodId, choices: chosen, qty: snapQty(qty, rules), itemNote: note.trim() });
  };

  return (
    <Stack gap="md">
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
        <Button onClick={add} fullWidth size="lg">
          {price === null ? addLabel : `${addLabel} · ${formatCents(price * snapQty(qty, rules))}`}
        </Button>
      )}
    </Stack>
  );
}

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

function GoodDetails({
  shopId,
  data,
  good,
  drop,
  onAdd,
}: {
  shopId: string;
  data: StorefrontData;
  good: PublicGood;
  drop: PublicDrop | null;
  onAdd: (item: CartItem) => void;
}) {
  const action: GoodAction = drop ? 'order' : goodAction(good, data.ordering);
  const stock = action === 'sold_out' ? 'Sold out' : action === 'message' ? 'Message for availability' : stockLabel(good);
  const tone = action === 'message' ? STATUS_COLOR.info : action === 'sold_out' || good.stockLeft === 0 ? STATUS_COLOR.error : STATUS_COLOR.warning;
  const tagNames = new Map(data.tags.map((tag) => [tag.tagId, tag.name]));
  const tags = good.tagIds.flatMap((tagId) => tagNames.get(tagId) ?? []);
  const offered = drop
    ? `Pickup ${longDate(drop.pickupDate)}. ${drop.state === 'open' ? `Order by ${longDate(drop.closesOn)}` : `Orders open ${longDate(drop.opensOn)}`}.`
    : offeredLabel(good, data.ordering.today, longDate);
  return (
    <Stack gap="md">
      <Title order={1} className={classes.wrap}>
        {good.name}
      </Title>
      {good.imageUrl && (
        <AspectRatio ratio={4 / 3}>
          <Image src={good.imageUrl} alt={good.name} radius="md" />
        </AspectRatio>
      )}
      <Group gap="sm">
        <Text fw={600} size="lg">
          {priceLabel(good)}
        </Text>
        {stock && (
          <Badge variant="light" color={tone}>
            {stock}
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
      <Fact label={drop ? drop.name : 'Available'}>{offered}</Fact>
      <Fact label="Quantity available">{amountLabel(good)}</Fact>
      <Fact label="Allergens">{good.allergens}</Fact>
      <Fact label="Ingredients">{good.ingredients.join(', ')}</Fact>
      <Divider />
      <GoodForm
        shopId={shopId}
        good={good}
        paused={data.shop.paused}
        action={action}
        addLabel="Add to order"
        closedReason={drop && drop.state !== 'open' ? `Orders open ${longDate(drop.opensOn)}` : null}
        onAdd={onAdd}
      />
    </Stack>
  );
}

/** Goes back to the menu where the customer left it, or opens it fresh when they came straight to this page. */
function useBackToMenu() {
  const navigate = useNavigate();
  const location = useLocation();
  const cameFromMenu = location.key !== 'default';
  return () => {
    if (cameFromMenu) void navigate(-1);
    else void navigate('/');
  };
}

export function GoodPage({ shopId }: { shopId: string }) {
  const { goodId = '' } = useParams();
  const [params] = useSearchParams();
  const dropId = params.get('drop');
  const { data, error, isPending, refetch, isFetching } = useStorefront(shopId);
  const [cart, setCart] = useCart(shopId);
  const [dropCart, setDropCart] = useCart(shopId, 'drop');
  const back = useBackToMenu();
  useShopIcon(data?.shop.logoUrl ?? '');
  // Block body: newer browsers return a Promise from scrollTo, and React would call it as a cleanup and crash.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [goodId]);

  const drop = dropId === null ? null : (data?.drops?.find((candidate) => candidate.dropId === dropId) ?? null);
  const good = (dropId === null ? data?.goods : drop?.goods)?.find((candidate) => candidate.goodId === goodId);

  let body;
  if (isPending) {
    body = (
      <Text aria-busy="true" c="dimmed">
        Loading…
      </Text>
    );
  } else if (!data) {
    body = (
      <Stack gap="md">
        <Title order={1}>We couldn’t load this good</Title>
        <Text>{error instanceof ApiError ? error.friendly : 'Something went wrong.'}</Text>
        <Button onClick={() => void refetch()} loading={isFetching} w="fit-content">
          Try again
        </Button>
      </Stack>
    );
  } else if (!good) {
    body = (
      <Stack gap="md">
        <Title order={1}>We couldn’t find that good</Title>
        <Text>It may have come off the menu. The menu shows everything you can order now.</Text>
      </Stack>
    );
  } else {
    body = (
      <GoodDetails
        key={good.goodId}
        shopId={shopId}
        data={data}
        good={good}
        drop={drop}
        onAdd={(item) => {
          if (drop) setDropCart((current) => addToDropCart(data.drops ?? [], current, item));
          else setCart((current) => addToCart(current, item));
          notifications.show({ message: `Added ${good.name} to your ${drop ? 'order' : 'cart'}.` });
          back();
        }}
      />
    );
  }

  return (
    <>
      <Stack gap="lg">
        <Anchor
          component={Link}
          to="/"
          w="fit-content"
          onClick={(event) => {
            event.preventDefault();
            back();
          }}
        >
          ← Back to the menu
        </Anchor>
        {body}
      </Stack>
      {data && <RequestBar data={data} cart={cart} onCartChange={setCart} dropCart={dropCart} onDropCartChange={setDropCart} />}
      <StorefrontFooter name={data?.shop.name ?? APP_NAME} />
    </>
  );
}

/** The good page at `#/good/:goodId` (or `?drop=` for a drop's good). */
export function GoodScreen() {
  return (
    <StandalonePage>
      {SHOP_ID ? (
        <GoodPage shopId={SHOP_ID} />
      ) : (
        <>
          <NotSetUp audience="customer" />
          <StorefrontFooter name={APP_NAME} />
        </>
      )}
    </StandalonePage>
  );
}
