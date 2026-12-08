/** The Goods tab: everything the shop sells, with search and filters (plan Section 7, P3-T01). */
import { useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Group,
  Paper,
  NativeSelect,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Switch,
  Tabs,
  Text,
  Tooltip,
  TextInput,
  Title,
} from '@mantine/core';
import { SectionSwitch } from '../settings/SectionSwitch';
import { IconArrowsSort, IconChecks, IconPlus, IconRefresh, IconSearch, IconStar, IconStarFilled } from '@tabler/icons-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { adminPaths } from '../../logic/siteLinks';
import { ApiError, friendlyError } from '../../api/client';
import { DrivePhoto } from '../../components/DrivePhoto';
import { GoodPhotoStandIn } from '../../components/GoodPhotoStandIn';
import { goodIconKind } from '../../logic/goodIcon';
import { formatCents } from '../../components/formatMoney';
import type { GoodRecord, GoodsData, GoodStatus } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { useIsWideScreen } from '../shell/useIsWideScreen';
import { addOnPriceText, filterGoods, offeredOn, priceText, type GoodsFilter } from './goodForm';
import { goodsKey, useGoods } from './goodsApi';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { ReorderGoods } from './ReorderGoods';
import {
  GOODS_STATUS_LABELS,
  GOODS_STATUS_VIEWS,
  GOODS_TYPE_LABELS,
  GOODS_TYPES,
  goodsTitle,
  goodsTypeKind,
  goodsViewParams,
  readGoodsStatus,
  readGoodsType,
  type GoodsStatusView,
  type GoodsType,
} from './goodsViewParam';
import { PHOTO_WIDTH, photoAtWidth } from '../../logic/drive';
import { BakeryLoader } from '../../components/BakeryLoader';
import classes from './GoodsScreen.module.css';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere' } as const;

const STATUS_BADGE: Record<GoodStatus, { color?: string; variant: 'light' | 'outline' }> = {
  Active: { variant: 'light' },
  Hidden: { color: STATUS_COLOR.warning, variant: 'outline' },
  Archived: { color: 'neutral', variant: 'outline' },
};

function FeatureStar({ shopId, good }: { shopId: string; good: GoodRecord }) {
  const save = useInstantSave(shopId);
  const feature = () => {
    const featured = !good.featured;
    void save({
      action: 'goods.setFeatured',
      payload: { goodId: good.goodId, featured },
      label: `${featured ? 'Feature' : 'Stop featuring'} ${good.name}`,
      items: [`goods:${good.goodId}`],
      patches: [
        patch<GoodsData>(goodsKey(shopId), (old) => ({
          ...old,
          goods: old.goods.map((g) => (g.goodId === good.goodId ? { ...g, featured } : g)),
        })),
      ],
    });
  };
  const hint = good.featured ? 'In Featured items on your storefront. Tap to take it out.' : 'Add to Featured items on your storefront';
  return (
    <Tooltip label={hint} position="left" multiline w={220}>
      <ActionIcon
        variant="default"
        size={44}
        aria-label={`Feature ${good.name}`}
        aria-pressed={good.featured}
        onClick={feature}
        pos="absolute"
        bottom={8}
        right={8}
      >
        {good.featured ? <IconStarFilled aria-hidden size={20} /> : <IconStar aria-hidden size={20} />}
      </ActionIcon>
    </Tooltip>
  );
}

/** An add-on can't be featured, so its card has no star (ADDON-01). */
function AddOnCard({ good, offeredCount }: { good: GoodRecord; offeredCount: number }) {
  return (
    <Card withBorder h="100%" component={Link} to={adminPaths.good(good.goodId)} aria-label={good.name}>
      <GoodSummary good={good} category="" offeredCount={offeredCount} />
    </Card>
  );
}

function GoodCard({ shopId, good, category }: { shopId: string; good: GoodRecord; category: string }) {
  return (
    <Box pos="relative">
      <Card withBorder h="100%" pb={60} component={Link} to={adminPaths.good(good.goodId)} aria-label={good.name}>
        <GoodSummary good={good} category={category} />
      </Card>
      <FeatureStar shopId={shopId} good={good} />
    </Box>
  );
}

/** While selecting, the whole card is the checkbox's label, so a tap anywhere picks it (GOODS-BULK-01). */
function SelectableCard({ good, category, checked, onToggle }: { good: GoodRecord; category: string; checked: boolean; onToggle: () => void }) {
  return (
    <Card withBorder h="100%" pb={60} component="label" pos="relative" style={{ cursor: 'pointer' }}>
      <GoodSummary good={good} category={category} />
      <Checkbox
        size="md"
        aria-label={`Select ${good.name}`}
        checked={checked}
        onChange={onToggle}
        pos="absolute"
        bottom={18}
        right={18}
      />
    </Card>
  );
}

function GoodSummary({ good, category, offeredCount }: { good: GoodRecord; category: string; offeredCount?: number }) {
  const badge = STATUS_BADGE[good.status];
  const addOn = good.kind === 'addon';
  return (
    <>
      <Card.Section>
        {good.imageUrl ? (
          <DrivePhoto src={photoAtWidth(good.imageUrl, PHOTO_WIDTH.card)} alt="" h={140} fit="cover" loading="lazy" />
        ) : (
          <GoodPhotoStandIn kind={goodIconKind(category, good.name, good.kind === 'box')} h={140} />
        )}
      </Card.Section>
      <Stack gap={4} mt="sm">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>
            {good.name}
          </Text>
          <Badge color={badge.color} variant={badge.variant} style={{ flexShrink: 0 }}>
            {good.status}
          </Badge>
        </Group>
        <Text size="sm">{addOn ? addOnPriceText(good.price, formatCents, good.alwaysIncluded) : priceText(good, formatCents)}</Text>
        {offeredCount !== undefined && (
          <Text size="sm" c="dimmed">
            {offeredCount === 0 ? 'Not on any good yet' : `On ${offeredCount} ${offeredCount === 1 ? 'good' : 'goods'}`}
          </Text>
        )}
        {good.featured && (
          <Text size="sm" fw={600}>
            Featured
          </Text>
        )}
        {category && (
          <Text size="sm" c="dimmed" style={wrap}>
            {category}
          </Text>
        )}
        {!good.sellable && !addOn && (
          <Text size="sm" c="dimmed">
            Not for sale
          </Text>
        )}
      </Stack>
    </>
  );
}

export function GoodsScreen() {
  const { shopId } = useAdminContext();
  const goods = useGoods(shopId);
  const isWide = useIsWideScreen();
  // The status list lives in the address, so the side navigation on wide screens can pick it too (D-043).
  const [searchParams, setSearchParams] = useSearchParams();
  const status = readGoodsStatus(searchParams);
  const type = readGoodsType(searchParams);
  const kind = goodsTypeKind(type);
  const boxes = type === 'boxes';
  const addOns = type === 'addons';
  const go = (nextStatus: GoodsStatusView, nextType: GoodsType) =>
    setSearchParams(goodsViewParams(nextStatus, nextType), { replace: true });
  const setStatus = (next: GoodsStatusView) => go(next, type);
  const [rest, setRest] = useState<Omit<GoodsFilter, 'status' | 'kind'>>({ search: '', categoryId: '', sellableOnly: false });
  // Add-ons have no category and are never for sale on their own, so those filters don't apply to them.
  const filter: GoodsFilter = addOns ? { ...rest, categoryId: '', sellableOnly: false, status, kind } : { ...rest, status, kind };
  const addPath = boxes ? '/admin/goods/new?kind=box' : addOns ? '/admin/goods/new?kind=addon' : '/admin/goods/new';
  const addLabel = boxes ? 'Add a box' : addOns ? 'Add an add-on' : 'Add a good';
  const noun = boxes ? 'boxes' : addOns ? 'add-ons' : 'goods';
  const change = (changes: Partial<Omit<GoodsFilter, 'status' | 'kind'>>) => setRest((current) => ({ ...current, ...changes }));
  const [reordering, setReordering] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const navigate = useNavigate();
  const toggle = (goodId: string) =>
    setSelected((current) => (current.includes(goodId) ? current.filter((id) => id !== goodId) : [...current, goodId]));
  const stopSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };
  let shownIds: string[] = [];

  let body;
  if (goods.isPending) {
    body = (
      <BakeryLoader name="Loading goods" />
    );
  } else if (goods.isError && !goods.data) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your goods">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{errorText(goods.error)}</Text>
          <Button variant="light" onClick={() => void goods.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (!goods.data.goods.some((good) => good.kind === kind)) {
    body = (
      <Stack gap="sm" align="flex-start">
        <Text c="dimmed">
          {boxes
            ? 'No boxes yet. A box holds a set number of your goods, like a cookie box with 4 of each kind.'
            : addOns
              ? 'No add-ons yet. An add-on is an extra customers can tick when they order a good, like a gift box. It’s never sold on its own.'
              : 'No goods yet. Add the first thing you bake and sell.'}
        </Text>
        <Button component={Link} to={addPath} variant="light">
          {addLabel}
        </Button>
      </Stack>
    );
  } else {
    const categoryName = new Map(goods.data.categories.map((category) => [category.categoryId, category.name]));
    const shown = filterGoods(goods.data.goods, filter);
    shownIds = shown.map((good) => good.goodId);
    body = shown.length === 0 ? (
      <Text c="dimmed">{`No ${noun} match these filters.`}</Text>
    ) : (
      <SimpleGrid cols={{ base: 1, xs: 2, lg: 3 }} spacing="sm">
        {shown.map((good) =>
          addOns ? (
            <AddOnCard key={good.goodId} good={good} offeredCount={offeredOn(goods.data.goods, good.goodId).length} />
          ) : selecting ? (
            <SelectableCard
              key={good.goodId}
              good={good}
              category={categoryName.get(good.categoryId) ?? ''}
              checked={selected.includes(good.goodId)}
              onToggle={() => toggle(good.goodId)}
            />
          ) : (
            <GoodCard key={good.goodId} shopId={shopId} good={good} category={categoryName.get(good.categoryId) ?? ''} />
          ),
        )}
      </SimpleGrid>
    );
  }

  if (reordering && goods.data) {
    return (
      <Stack gap="md">
        <Title order={1}>Storefront order</Title>
        <ReorderGoods shopId={shopId} goods={goods.data.goods} onDone={() => setReordering(false)} />
      </Stack>
    );
  }

  const categories = goods.data?.categories ?? [];
  return (
    <Stack gap="section">
      <Stack gap="md">
        <Group justify="space-between">
          <Title order={1}>{isWide ? goodsTitle(status, type) : 'Goods'}</Title>
          <Group gap="xs">
            {goods.data && goods.data.goods.length > 0 && !selecting && !addOns && (
              <Button variant="light" leftSection={<IconChecks aria-hidden size={18} />} onClick={() => setSelecting(true)}>
                Select
              </Button>
            )}
            {goods.data && goods.data.goods.length > 1 && !addOns && (
              <Button variant="light" leftSection={<IconArrowsSort aria-hidden size={18} />} onClick={() => setReordering(true)}>
                Reorder
              </Button>
            )}
            <Button component={Link} to={addPath} leftSection={<IconPlus aria-hidden size={18} />}>
              {addLabel}
            </Button>
            <ActionIcon variant="subtle" size={44} aria-label="Refresh goods" loading={goods.isFetching} onClick={() => void goods.refetch()}>
              <IconRefresh aria-hidden size={22} />
            </ActionIcon>
          </Group>
        </Group>
        <Tabs value={type} onChange={(value) => go(status, GOODS_TYPES.find((option) => option === value) ?? 'goods')}>
          <Tabs.List>
            {GOODS_TYPES.map((option) => (
              <Tabs.Tab key={option} value={option}>
                {GOODS_TYPE_LABELS[option]}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>
        <Group gap="lg">
          <SectionSwitch shopId={shopId} settingKey="section_featured_on" label="Show Featured items on storefront" />
          <SectionSwitch shopId={shopId} settingKey="section_menu_on" label="Show Menu on storefront" />
        </Group>
        <TextInput
          type="search"
          label={`Search ${noun}`}
          placeholder="Name, description or allergen"
          leftSection={<IconSearch aria-hidden size={18} />}
          value={filter.search}
          maxLength={100}
          onChange={(event) => change({ search: event.currentTarget.value })}
        />
        {!isWide && (
          <SegmentedControl
            fullWidth
            aria-label="Status"
            data={GOODS_STATUS_VIEWS.map((view) => ({ value: view, label: GOODS_STATUS_LABELS[view] }))}
            value={status}
            onChange={(value) => setStatus(value as GoodsStatusView)}
          />
        )}
        {categories.length > 0 && !addOns && (
          <NativeSelect
            label="Category"
            data={[{ value: '', label: 'All categories' }, ...categories.map((category) => ({ value: category.categoryId, label: category.name }))]}
            value={filter.categoryId}
            onChange={(event) => change({ categoryId: event.currentTarget.value })}
          />
        )}
        {!addOns && (
          <Switch
            label={boxes ? 'Only boxes for sale' : 'Only goods for sale'}
            checked={filter.sellableOnly}
            onChange={(event) => change({ sellableOnly: event.currentTarget.checked })}
          />
        )}
      </Stack>
      {body}
      {selecting && (
        <Paper withBorder p="sm" className={classes.selectBar} role="region" aria-label="Selected goods">
          <Group justify="space-between" gap="xs">
            <Text fw={600} aria-live="polite">
              {selected.length} selected
            </Text>
            <Group gap="xs">
              <Button
                variant="subtle"
                size="compact-sm"
                onClick={() => setSelected((current) => [...new Set([...current, ...shownIds])])}
              >
                Select all shown
              </Button>
              <Button variant="subtle" size="compact-sm" disabled={selected.length === 0} onClick={() => setSelected([])}>
                Clear
              </Button>
              <Button variant="default" size="compact-sm" onClick={stopSelecting}>
                Cancel
              </Button>
              <Button disabled={selected.length === 0} onClick={() => void navigate('/admin/goods/bulk', { state: { goodIds: selected } })}>
                Edit selected
              </Button>
            </Group>
          </Group>
        </Paper>
      )}
    </Stack>
  );
}
