import { Badge, Box, Card, Group, Stack, Text } from '@mantine/core';
import { Link } from 'react-router';
import { IconArrowRight, IconBuildingStore, IconMapPin } from '@tabler/icons-react';
import {
  clockLabel,
  farmstandItemNote,
  NOTICE_REASON_LABEL,
  noticeClosedText,
  type FarmstandNote,
  type FarmstandNotice,
} from '../logic/farmstand';
import { FarmstandNoticeIcon } from '../components/FarmstandNoticeIcon';
import type { PublicFarmstand, StorefrontData } from '../logic/storefrontContracts';
import { GoodCard, useGoodLink } from './GoodCard';
import { iconKindOf } from './goodLabels';
import { filterMenu, goodsFilterOptions, menuSections, validGoodsFilter } from './menu';
import { useGoodsFilter } from './useGoodsFilter';
import { GoodsSearchFilters } from '../components/GoodsSearchFilters';
import classes from './Storefront.module.css';
import small from './SmallGoodCard.module.css';
import { SmallGoodCard } from './SmallGoodCard';

const NOTE_TONE: Record<FarmstandNote['kind'], 'error' | 'warning' | 'info'> = {
  soldOut: 'error',
  comingSoon: 'info',
  count: 'warning',
};

/** Whether it is open, and until when by this device's clock. */
export function farmstandStatusText(open: boolean, openUntil: string): string {
  if (!open) return 'Closed right now. Come back soon!';
  const until = clockLabel(openUntil);
  return until ? `Open now until ${until}` : 'Open now';
}

type FarmstandItem = PublicFarmstand['items'][number];

/** Whether it is open (or why it's closed) and where to find it. */
function FarmstandStatus({ farmstand, open, notice }: { farmstand: PublicFarmstand; open: boolean; notice: FarmstandNotice | null }) {
  return (
    <>
      {notice ? (
        <Group gap="xs" wrap="nowrap" align="flex-start" className={classes.farmstandNotice} data-notice>
          <FarmstandNoticeIcon icon={notice.icon} className={classes.farmstandIcon} />
          <Stack gap={2} style={{ minWidth: 0 }}>
            <Text fw={600} className={classes.wrap}>
              {noticeClosedText(notice.until, new Date())}
              {notice.reason === 'other' ? '' : `: ${NOTICE_REASON_LABEL[notice.reason]}`}
            </Text>
            {notice.message && <Text className={classes.wrap}>{notice.message}</Text>}
          </Stack>
        </Group>
      ) : (
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <IconBuildingStore size={22} aria-hidden="true" className={classes.farmstandIcon} />
          <Text fw={600} className={classes.wrap}>
            {farmstandStatusText(open, farmstand.openUntil)}
          </Text>
        </Group>
      )}
      {farmstand.location && (
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <IconMapPin size={22} aria-hidden="true" className={classes.farmstandIcon} />
          <Text className={classes.wrap}>{farmstand.location}</Text>
        </Group>
      )}
    </>
  );
}

/** A farmstand good: bought in person, so it opens view-only details. */
function FarmstandCard({ item, categories }: { item: FarmstandItem; categories: StorefrontData['categories'] }) {
  const goodLink = useGoodLink();
  const note = farmstandItemNote(item);
  return (
    <GoodCard
      good={item.good}
      iconKind={iconKindOf(item.good, categories)}
      to={goodLink(item.good.goodId, undefined, true)}
      note={note && { label: note.label, tone: NOTE_TONE[note.kind] }}
      soldOut={note?.kind === 'soldOut'}
    >
      <Badge variant="light" className={classes.inPersonBadge}>
        Buy in person only
      </Badge>
    </GoodCard>
  );
}

/** How many farmstand goods the open drop's page shows beside View all farmstand items (FS-DROP-01). */
export const FARMSTAND_PREVIEW_COUNT = 3;

/** The first few farmstand goods, ones still for sale first. */
export function farmstandPreviewItems(items: readonly FarmstandItem[], count = FARMSTAND_PREVIEW_COUNT): FarmstandItem[] {
  const forSale = items.filter((item) => farmstandItemNote(item)?.kind !== 'soldOut');
  const soldOut = items.filter((item) => farmstandItemNote(item)?.kind === 'soldOut');
  return [...forSale, ...soldOut].slice(0, count);
}

/**
 * While a drop is open the farmstand has its own page (SITE-01); the drop's page keeps a short farmstand section in
 * its place: whether it's open, three goods on small cards (so they don't compete with the drop's) and a filled
 * View all farmstand items card in the fourth spot (FS-DROP-01).
 */
export function FarmstandPreview({
  farmstand,
  open,
  notice = null,
  categories,
  to = '/farmstand',
}: {
  farmstand: PublicFarmstand;
  open: boolean;
  notice?: FarmstandNotice | null;
  categories: StorefrontData['categories'];
  to?: string;
}) {
  const goodLink = useGoodLink();
  const items = farmstandPreviewItems(farmstand.items);
  return (
    <>
      <FarmstandStatus farmstand={farmstand} open={open} notice={notice} />
      <Box className={small.grid} mt="xs">
        {items.map((item) => {
          const note = farmstandItemNote(item);
          return (
            <SmallGoodCard
              key={item.good.goodId}
              good={item.good}
              iconKind={iconKindOf(item.good, categories)}
              to={goodLink(item.good.goodId, undefined, true)}
              note={note && { label: note.label, tone: NOTE_TONE[note.kind] }}
              soldOut={note?.kind === 'soldOut'}
            />
          );
        })}
        <Card component={Link} to={to} radius="md" className={small.viewAll}>
          <Text fw={600} className={classes.wrap}>
            View all farmstand items
          </Text>
          <IconArrowRight size={22} aria-hidden="true" />
        </Card>
      </Box>
    </>
  );
}

/**
 * What's on the farmstand (FS-03, D-155): whether it's open, where to find it and its goods. Everything is bought in
 * person, first come, first served, so the cards open view-only details. Loaded after the page shows (it sits below the
 * menu), to keep the storefront's first load small.
 */
export default function FarmstandBody({
  farmstand,
  open,
  notice = null,
  categories,
  tags,
}: {
  farmstand: PublicFarmstand;
  open: boolean;
  /** A closed notice still running by this device's clock (FS-NOTICE-01). */
  notice?: FarmstandNotice | null;
  categories: StorefrontData['categories'];
  tags: StorefrontData['tags'];
}) {
  const sections = menuSections(categories, farmstand.items.map((item) => item.good));
  const options = goodsFilterOptions(sections);
  const [filter, setFilter] = useGoodsFilter('farmstand');
  const active = validGoodsFilter(filter, options);
  const matchingIds = new Set(filterMenu(sections, active, tags).flatMap((section) => section.goods.map((good) => good.goodId)));
  const shown = farmstand.items.filter((item) => matchingIds.has(item.good.goodId));
  return (
    <>
      <FarmstandStatus farmstand={farmstand} open={open} notice={notice} />
      <GoodsSearchFilters section="Farmstand" value={active} onChange={setFilter} options={options} count={shown.length} />
      <Box className={classes.goodGrid} mt="xs">
        {shown.map((item) => (
          <FarmstandCard key={item.good.goodId} item={item} categories={categories} />
        ))}
      </Box>
    </>
  );
}
