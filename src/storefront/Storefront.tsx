import { Fragment, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  Accordion,
  Divider,
  Alert,
  Box,
  Anchor,
  Button,
  Chip,
  CloseButton,
  Group,
  Paper,
  Rating,
  Image,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { IconBuildingStore, IconSearch } from '@tabler/icons-react';
import { farmstandBannerText } from '../logic/farmstandStatus';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router';
import { ApiError } from '../api/client';
import type { PublicDrop, PublicGood, StorefrontData } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { DropHero, dropDates } from './DropHero';
import { RequestBar } from './RequestBar';
import { useCart } from './useCart';
import { addToCart, addToDropCart } from './cart';
import { GoodCard, useGoodLink } from './GoodCard';
import { iconKindOf } from './goodLabels';
import type { GoodChoice } from './GoodSheet';
import { bookedOrders, goodAction, type GoodAction } from './goodAction';
import { countMatches, filterMenu, menuSections, type MenuFilter } from './menu';
import { useStorefront } from './storefrontApi';
import { useTestMode } from './testMode';
import { TestModeNotice } from './TestModeNotice';
import { jumpTo, NAV_TARGET, StoreHeader } from './StoreHeader';
import { StoreHero } from './StoreHero';
import { useShopIcon } from '../components/useShopIcon';
import classes from './Storefront.module.css';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';
import { usePreloadStorefrontCode } from './usePreloadStorefrontCode';
import { BakeryLoader } from '../components/BakeryLoader';
import { useFarmstandOpen } from './useFarmstandOpen';
import { DecorSides, decorSides, SectionIcon, Separator, useDecorParallax, type DecorKey } from './decor';

const GoodSheet = lazy(() => import('./GoodSheet').then((module) => ({ default: module.GoodSheet })));
const FarmstandBody = lazy(() => import('./Farmstand'));
const ReviewForm = lazy(() => import('./ReviewForm').then((module) => ({ default: module.ReviewForm })));

const SECTION_IDS = {
  drop: 'drop',
  featured: 'featured',
  menu: 'menu',
  farmstand: 'farmstand',
  about: 'about',
  reviews: 'reviews',
  gallery: 'gallery',
  faq: 'faq',
  contact: 'contact',
} as const;

/**
 * A section of the page: a script label over a large heading (SF-R01, SF-C2-01). The heading's words also name the
 * section's link. Sections in the zigzag get a large faint icon to one side.
 */
function Section({
  id,
  title,
  eyebrow,
  photo,
  children,
}: {
  id?: string;
  title: string;
  eyebrow?: string;
  /** A small round photo beside the heading (the farmstand's). */
  photo?: ReactNode;
  children: ReactNode;
}) {
  const head = (
    <div className={classes.sectionHead}>
      {eyebrow && <Text className={classes.eyebrow}>{eyebrow}</Text>}
      <Title order={2} className={`${classes.display} ${classes.sectionTitle}`}>
        {title}
      </Title>
    </div>
  );
  return (
    <Stack component="section" id={id} gap="md" className={classes.section} aria-label={title} {...(id ? { [NAV_TARGET]: '' } : {})}>
      <SectionIcon decorKey={id} />
      {photo ? (
        <div className={`${classes.sectionHead} ${classes.headWithPhoto}`}>
          {head}
          {photo}
        </div>
      ) : (
        head
      )}
      {children}
    </Stack>
  );
}

/**
 * A full-width stripe of the page (D-076). Its background can fill the screen; its content stays within the
 * storefront's inner width. `raised` gives it the slightly different surface tone used to set it apart. `separator`
 * opens it with the wheat separator, spaced evenly above and below (SF-C2-01).
 */
export function Band({
  children,
  raised = false,
  separator = false,
  component = 'div',
}: {
  children: ReactNode;
  raised?: boolean;
  separator?: boolean;
  component?: 'div' | 'footer';
}) {
  const Tag = component;
  return (
    <Tag className={classes.band} data-raised={raised || undefined} data-separator={separator || undefined}>
      <div className={classes.inner}>
        {separator && <Separator />}
        {children}
      </div>
    </Tag>
  );
}

/** Goods grids (Featured, Menu, drops) use `.goodGrid`; the review and gallery grids keep these gaps. */
const GOOD_SPACING = { base: 'sm', sm: 'lg', lg: 'xl' };

function Prose({ children, lead = false }: { children: string; lead?: boolean }) {
  return <Text className={lead ? `${classes.prose} ${classes.lead}` : classes.prose}>{children}</Text>;
}

/**
 * The farmstand banner (K4, BANNER-02, D-157): a strip across the very top of the page that scrolls away with it
 * (D-098) and only says whether the farmstand is open. Tapping it jumps down to the farmstand.
 */
function FarmstandBanner({ open }: { open: boolean }) {
  return (
    <div className={classes.strip} data-open={open} role="status" aria-label="Farmstand">
      <div className={classes.inner}>
        <UnstyledButton className={classes.stripButton} onClick={() => jumpTo(SECTION_IDS.farmstand)}>
          <IconBuildingStore size={18} stroke={1.75} aria-hidden="true" className={classes.stripIcon} />
          <span className={classes.stripText}>{farmstandBannerText(open)}</span>
        </UnstyledButton>
      </div>
    </div>
  );
}

/**
 * A drop's goods (DR-01). Each opens its panel: an open drop's goods are added to the drop's order there; an upcoming
 * drop's goods can be looked at, with when orders open (BOX-03).
 */
function DropGoods({
  drop,
  goods,
  categories,
  id,
  title,
  eyebrow,
}: {
  drop: PublicDrop;
  goods: readonly PublicGood[];
  categories: StorefrontData['categories'];
  id: string;
  title: string;
  eyebrow?: string;
}) {
  const goodLink = useGoodLink();
  return (
    <Section id={id} title={title} eyebrow={eyebrow}>
      <Box className={classes.goodGrid}>
        {goods.map((good) => (
          <GoodCard key={good.goodId} good={good} iconKind={iconKindOf(good, categories)} to={goodLink(good.goodId, drop.dropId)} />
        ))}
      </Box>
    </Section>
  );
}

/** An upcoming drop (DR-01): what's coming and when, under the shop's own hero. Its goods open but can't be ordered yet. */
function UpcomingDrop({ drop, categories }: { drop: PublicDrop; categories: StorefrontData['categories'] }) {
  const goodLink = useGoodLink();
  return (
    <Section id={SECTION_IDS.drop} title={drop.name} eyebrow="Coming soon">
      <Text fw={600} className={classes.wrap}>
        {dropDates(drop)}
      </Text>
      {drop.message && <Prose lead>{drop.message}</Prose>}
      {drop.goods.length > 0 && (
        <Box className={classes.goodGrid}>
          {drop.goods.map((good) => (
            <GoodCard key={good.goodId} good={good} iconKind={iconKindOf(good, categories)} to={goodLink(good.goodId, drop.dropId)} />
          ))}
        </Box>
      )}
    </Section>
  );
}

/**
 * The menu's filters live in the page address (`?category=…&tag=…&q=…`), so they are still set after visiting a good
 * and coming back.
 */
function useMenuFilter(): [MenuFilter, (filter: MenuFilter) => void] {
  const [params, setParams] = useSearchParams();
  const filter: MenuFilter = { categoryId: params.get('category'), tagIds: params.getAll('tag'), query: params.get('q') ?? '' };
  const setFilter = (next: MenuFilter) =>
    setParams(
      [
        ...(next.categoryId === null ? [] : [['category', next.categoryId] as [string, string]]),
        ...next.tagIds.map((tagId): [string, string] => ['tag', tagId]),
        ...(next.query ? [['q', next.query] as [string, string]] : []),
      ],
      { replace: true, preventScrollReset: true },
    );
  return [filter, setFilter];
}

let savedScroll = 0;

/** Coming back to the storefront (from the request form, say) puts the customer where they were on the menu (BK-08). */
function useMenuScroll(ready: boolean) {
  const navigationType = useNavigationType();
  useEffect(() => {
    if (!ready) return undefined;
    if (navigationType === 'POP' && savedScroll > 0) window.scrollTo(0, savedScroll);
    const save = () => {
      savedScroll = window.scrollY;
    };
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
    // Only once the menu is on screen; a later navigation type change must not jump the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
}

/**
 * The menu, one part per category (BK-08). Customers can search, show one category and pick tags such as
 * “Gluten free”; a good must have every picked tag and every search word (SF-R01).
 */
function Menu({
  data,
  actions,
  drop,
}: {
  data: StorefrontData;
  actions: ReadonlyMap<string, GoodAction>;
  /** An open drop's menu lists only its goods, each opening the drop's own order (DR-01). */
  drop?: PublicDrop;
}) {
  const sections = menuSections(data.categories, drop ? drop.goods : data.goods);
  const [filter, setFilter] = useMenuFilter();
  const goodLink = useGoodLink();
  const tags = data.tags ?? [];
  const known = new Set(tags.map((tag) => tag.tagId));
  const active: MenuFilter = {
    categoryId: sections.some((section) => section.categoryId === filter.categoryId) ? filter.categoryId : null,
    tagIds: filter.tagIds.filter((tagId) => known.has(tagId)),
    query: filter.query ?? '',
  };
  const shown = filterMenu(sections, active);
  const counts = countMatches(sections, active);
  const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
  const shownCount = shown.reduce((sum, section) => sum + section.goods.length, 0);
  const searching = (active.query ?? '').trim() !== '';
  const filtering = active.categoryId !== null || active.tagIds.length > 0 || searching;
  const clear = () => setFilter({ categoryId: null, tagIds: [], query: '' });
  return (
    <Section id={SECTION_IDS.menu} title="Menu" eyebrow={drop ? 'In this drop' : 'Everything we bake'}>
      <Stack gap="sm">
        <TextInput
          type="search"
          label="Search the menu"
          placeholder="Name, flavor or ingredient"
          value={active.query}
          onChange={(event) => setFilter({ ...active, query: event.currentTarget.value })}
          leftSection={<IconSearch size={18} aria-hidden="true" />}
          rightSection={searching ? <CloseButton aria-label="Clear search" onClick={() => setFilter({ ...active, query: '' })} /> : null}
          className={classes.search}
        />
        {sections.length > 1 && (
          <Chip.Group value={active.categoryId ?? 'all'} onChange={(value) => setFilter({ ...active, categoryId: value === 'all' ? null : value })}>
            <div className={classes.chipRow} role="group" aria-label="Show category">
              <Chip value="all">
                All <span className={classes.chipCount}>{total}</span>
              </Chip>
              {sections.map((section) => (
                <Chip key={section.categoryId || 'more'} value={section.categoryId}>
                  {section.name} <span className={classes.chipCount}>{counts.get(section.categoryId) ?? 0}</span>
                </Chip>
              ))}
            </div>
          </Chip.Group>
        )}
        {tags.length > 0 && (
          <Chip.Group multiple value={[...active.tagIds]} onChange={(tagIds) => setFilter({ ...active, tagIds })}>
            <div className={classes.chipRow} role="group" aria-label="Only show goods that are">
              {tags.map((tag) => (
                <Chip key={tag.tagId} value={tag.tagId} variant="outline">
                  {tag.name}
                </Chip>
              ))}
            </div>
          </Chip.Group>
        )}
        <Group gap="sm" justify="space-between" mih={44}>
          <Text size="sm" c="dimmed" role="status">
            {shownCount === 1 ? '1 good' : `${shownCount} goods`}
          </Text>
          {filtering && (
            <Button variant="subtle" onClick={clear}>
              Clear filters
            </Button>
          )}
        </Group>
      </Stack>
      {shown.length === 0 && (
        <Text c="dimmed" className={classes.wrap}>
          {searching ? `No goods match “${(active.query ?? '').trim()}”.` : 'No goods match these filters.'}
        </Text>
      )}
      {shown.map((section) => (
        <Stack key={section.categoryId || 'more'} gap="xs" mt="md">
          {sections.length > 1 && <Title order={3}>{section.name}</Title>}
          {section.description && <Prose>{section.description}</Prose>}
          <Box className={classes.goodGrid} mt="xs">
            {section.goods.map((good) => (
              <GoodCard
                key={good.goodId}
                good={good}
                iconKind={iconKindOf(good, data.categories)}
                action={drop ? undefined : actions.get(good.goodId)}
                to={goodLink(good.goodId, drop?.dropId)}
              />
            ))}
          </Box>
        </Stack>
      ))}
    </Section>
  );
}

/** Reviews the baker picked, best first, and a Write a review button (SF-R10). */
function Reviews({ shopId, reviews }: { shopId: string; reviews: StorefrontData['reviews'] }) {
  const [writing, setWriting] = useState(false);
  const [opened, setOpened] = useState(false);
  const open = () => {
    setWriting(true);
    setOpened(true);
  };
  return (
    <Section id={SECTION_IDS.reviews} title="Reviews" eyebrow="What people are saying">
      {reviews.length > 0 && (
        <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing={GOOD_SPACING}>
          {reviews.map((review, index) => (
            <Paper key={index} component="figure" className={classes.reviewCard} p="lg" radius="lg">
              <Rating value={review.stars} readOnly aria-label={`${review.stars} of 5 stars`} role="img" />
              <Text component="blockquote" className={`${classes.prose} ${classes.wrap}`}>
                {review.review}
              </Text>
              <Text component="figcaption" size="sm" fw={700} className={classes.wrap}>
                {review.name}
              </Text>
            </Paper>
          ))}
        </SimpleGrid>
      )}
      <Group>
        <Button variant="default" onClick={open}>
          Write a review
        </Button>
      </Group>
      {writing && (
        <Suspense fallback={null}>
          <ReviewForm shopId={shopId} opened={opened} onClose={() => setOpened(false)} />
        </Suspense>
      )}
    </Section>
  );
}

/** 3 to 6 photos the baker picked, with good names or standalone captions. */
function Gallery({ photos }: { photos: StorefrontData['gallery'] }) {
  return (
    <Section id={SECTION_IDS.gallery} title="Gallery" eyebrow="Life at Annathan Farms">
      <SimpleGrid cols={{ base: 2, sm: 3 }} spacing={GOOD_SPACING}>
        {photos.map((photo, index) => (
          <figure key={index} className={classes.galleryItem}>
            <Image src={photoAtWidth(photo.imageUrl, PHOTO_WIDTH.card)} alt={photo.goodName} radius="lg" loading="lazy" className={classes.galleryPhoto} />
            <Text component="figcaption" size="sm" className={`${classes.galleryCaption} ${classes.wrap}`}>
              {photo.goodName}
            </Text>
          </figure>
        ))}
      </SimpleGrid>
    </Section>
  );
}

function Contact({ shop }: { shop: StorefrontData['shop'] }) {
  return (
    <Section id={SECTION_IDS.contact} title="Contact" eyebrow="Say hello">
      <Stack gap="xs">
        {shop.socialLinks.map((link) => (
          <Anchor key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
            {link.label}
          </Anchor>
        ))}
      </Stack>
    </Section>
  );
}

function FooterLine({ name, component }: { name: string; component?: 'footer' }) {
  return (
    <Group component={component} justify="space-between" wrap="nowrap">
      <Text size="sm" c="dimmed" className={classes.wrap}>
        © {new Date().getFullYear()} {name}
      </Text>
      <Anchor component={Link} to="/admin" size="sm">
        Baker sign-in
      </Anchor>
    </Group>
  );
}

/** The baker's small print, like a cottage food license number or LLC name, line by line (BRAND-DETAILS-01). */
function BusinessDetails({ text }: { text: string }) {
  return (
    <Text size="sm" c="dimmed" className={classes.prose} mb="md">
      {text}
    </Text>
  );
}

/**
 * Shop name and a small Baker sign-in link (plan Section 10.1). `band` fills the screen width on the storefront page,
 * where the footer also holds the shop's contact details (`contact`).
 */
export function StorefrontFooter({
  name,
  band = false,
  raised = true,
  contact,
  details = '',
}: {
  name: string;
  band?: boolean;
  /** The footer band's shade, so it differs from the band above it. */
  raised?: boolean;
  contact?: StorefrontData['shop'];
  /** The baker's Business details from Brand; blank shows nothing. */
  details?: string;
}) {
  if (band) {
    return (
      <Band raised={raised} component="footer">
        {contact && (
          <>
            <Contact shop={contact} />
            <Divider my="section" />
          </>
        )}
        {details.trim() !== '' && <BusinessDetails text={details.trim()} />}
        <FooterLine name={name} />
      </Band>
    );
  }
  return (
    <>
      <Divider my="section" />
      <FooterLine name={name} component="footer" />
    </>
  );
}


/**
 * A rounded accent panel with one clear ask (SF-R01): it sends customers with something special in mind to the
 * shop's contact details.
 */
/** The special request panel. The baker can reword it or turn it off (SF-R06); blank fields keep these words. */
function ContactPanel({ shop }: { shop: StorefrontData['shop'] }) {
  return (
    <div className={classes.section}>
      <section className={classes.ctaPanel} aria-labelledby="cta-title">
        <SectionIcon decorKey="cta" />
        <Title order={2} id="cta-title" className={`${classes.display} ${classes.ctaTitle}`}>
          {shop.ctaTitle.trim() || 'Have something special in mind?'}
        </Title>
        <Text size="lg" className={classes.ctaText}>
          {shop.ctaText.trim() || 'Tell us about your celebration and we’ll see what we can bake.'}
        </Text>
        <Button size="lg" className={classes.ctaButton} onClick={() => jumpTo(SECTION_IDS.contact)}>
          {shop.ctaButton.trim() || 'Get in touch'}
        </Button>
      </section>
    </div>
  );
}

/**
 * The good side panel's place in the address (`?good=ID&drop=ID`, SF-R09), so a good can be linked to and the phone's
 * back gesture closes it. The last good stays chosen while the panel slides away.
 */
function useGoodSheet() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const goodId = params.get('good');
  const dropId = params.get('drop');
  const inPersonOnly = params.get('farmstand') === '1';
  const [shown, setShown] = useState<{ goodId: string; dropId: string | null; inPersonOnly: boolean } | null>(null);
  if (goodId !== null && (shown?.goodId !== goodId || shown.dropId !== dropId || shown.inPersonOnly !== inPersonOnly)) {
    setShown({ goodId, dropId, inPersonOnly });
  }
  const openedHere = typeof location.state === 'object' && location.state !== null && 'sheet' in location.state;
  const close = () => {
    if (openedHere) void navigate(-1);
    else
      setParams(
        (current) => {
          current.delete('good');
          current.delete('drop');
          current.delete('farmstand');
          return current;
        },
        { replace: true, preventScrollReset: true },
      );
  };
  return { opened: goodId !== null, shown, close };
}

/** The good the address names, from the menu, a drop or the view-only farmstand; null when it isn't there. */
function chooseGood(data: StorefrontData, shown: { goodId: string; dropId: string | null; inPersonOnly: boolean }): GoodChoice | null {
  if (shown.inPersonOnly) {
    const good = data.farmstand?.items.find((item) => item.good.goodId === shown.goodId)?.good;
    return good ? { good, drop: null, inPersonOnly: true } : null;
  }
  const drop = shown.dropId === null ? null : (data.drops?.find((candidate) => candidate.dropId === shown.dropId) ?? null);
  if (shown.dropId !== null && !drop) return null;
  const good = (drop ? drop.goods : data.goods).find((candidate) => candidate.goodId === shown.goodId);
  return good ? { good, drop } : null;
}

/** The storefront's content (plan Section 10.1). Sections with nothing to show are hidden. */
export function Storefront({ shopId, fallbackName }: { shopId: string; fallbackName: string }) {
  const { data, error, isPending, refetch, isFetching } = useStorefront(shopId);
  const { online } = useNetwork();
  const [cart, setCart] = useCart(shopId);
  const [dropCart, setDropCart] = useCart(shopId, 'drop');
  useShopIcon(data?.shop.logoUrl ?? '');
  useMenuScroll(data !== undefined);
  usePreloadStorefrontCode(data !== undefined);
  useDecorParallax();
  const goodLink = useGoodLink();
  const sheet = useGoodSheet();
  const farmstandOpen = useFarmstandOpen(data?.farmstand?.openUntil ?? '');
  const testLinkGone = useTestMode().expired;

  if (isPending) {
    return <BakeryLoader fullScreen label="Getting the menu ready…" />;
  }
  if (!data) {
    const message = error instanceof ApiError ? error.friendly : 'Something went wrong.';
    return (
      <>
        <Band>
          <Stack gap="md">
            <Title order={1}>We couldn’t load the menu</Title>
            <Text>{message}</Text>
            <Button onClick={() => void refetch()} loading={isFetching} w="fit-content">
              Try again
            </Button>
          </Stack>
        </Band>
        <StorefrontFooter name={fallbackName} band />
      </>
    );
  }

  const { shop } = data;
  // The baker's Visible sections (VIS-01, D-158). Hero and footer always show.
  const { sections } = shop;
  // One drop at a time (DR-01). While it is open, it takes over the page's Featured items and Menu.
  const drop = data.drops?.[0];
  const openDrop = drop?.state === 'open' ? drop : undefined;
  const upcomingDrop = drop?.state === 'upcoming' && sections.upcomingDrop ? drop : undefined;
  const featured = !sections.featured
    ? []
    : openDrop
      ? openDrop.goods.filter((good) => openDrop.featured.includes(good.goodId))
      : data.goods.filter((good) => good.featured);
  // Menu off hides the everyday menu only: an open drop's goods always show (K14).
  const menuShown = openDrop !== undefined || sections.menu;
  const menuCount = openDrop ? openDrop.goods.length : data.goods.length;
  const hasAbout = sections.about && shop.aboutText.trim() !== '';
  const hasPolicies = sections.policies && shop.policiesText.trim() !== '';
  const hasFaq = sections.faq && data.faq.length > 0;
  const hasGallery = sections.gallery && data.gallery.length > 0;
  const booked = bookedOrders(data.ordering);
  const actions = new Map(data.goods.map((good) => [good.goodId, goodAction(good, data.ordering, booked)]));
  // The baker's email and phone stay off the public page (D-130); only social links show.
  const hasContact = shop.socialLinks.length > 0;
  const jumps = [
    { id: SECTION_IDS.drop, label: 'Coming soon', show: upcomingDrop !== undefined },
    { id: SECTION_IDS.featured, label: 'Featured items', show: featured.length > 0 },
    { id: SECTION_IDS.menu, label: 'Menu', show: menuShown && menuCount > 0 },
    { id: SECTION_IDS.farmstand, label: 'Farmstand', show: data.farmstand !== null },
    { id: SECTION_IDS.about, label: 'About', show: hasAbout },
    { id: SECTION_IDS.reviews, label: 'Reviews', show: shop.reviewsOn && data.reviews.length > 0 },
    { id: SECTION_IDS.faq, label: 'FAQ', show: hasFaq },
    { id: SECTION_IDS.contact, label: 'Contact', show: hasContact },
  ].filter((jump) => jump.show);

  const testMode = data.testMode === true;
  const hasNotices = !online || shop.paused || testMode || testLinkGone;
  const hasCta = hasContact && shop.ctaOn;
  const featuredGoods =
    featured.length > 0 &&
    (openDrop ? (
      <DropGoods drop={openDrop} goods={featured} categories={data.categories} id={SECTION_IDS.featured} title="Featured items" eyebrow="Baker’s picks" />
    ) : (
      <Section id={SECTION_IDS.featured} title="Featured items" eyebrow="Baker’s picks">
        <Box className={classes.goodGrid}>
          {featured.map((good) => (
            <GoodCard
              key={good.goodId}
              good={good}
              iconKind={iconKindOf(good, data.categories)}
              action={actions.get(good.goodId)}
              to={goodLink(good.goodId)}
            />
          ))}
        </Box>
      </Section>
    ));
  const goodSheet = sheet.shown && (
    <Suspense fallback={null}>
      <GoodSheet
        shopId={shopId}
        data={data}
        choice={chooseGood(data, sheet.shown)}
        opened={sheet.opened}
        onClose={sheet.close}
        onAdd={(item, { drop: itsDrop }) => {
          if (itsDrop) setDropCart((current) => addToDropCart(data.drops ?? [], current, item));
          else setCart((current) => addToCart(current, item));
          sheet.close();
        }}
      />
    </Suspense>
  );
  const emptyMenu = (text: string) => (
    <Section id={SECTION_IDS.menu} title="Menu" eyebrow="Everything we bake">
      <Text c="dimmed">{text}</Text>
    </Section>
  );

  const shownDecor = new Set<DecorKey>();
  if (menuShown) shownDecor.add('menu');
  if (data.farmstand) shownDecor.add('farmstand');
  if (upcomingDrop) shownDecor.add('drop');
  if (featured.length > 0) shownDecor.add('featured');
  if (hasAbout) shownDecor.add('about');
  if (shop.reviewsOn) shownDecor.add('reviews');
  if (hasGallery) shownDecor.add('gallery');
  if (hasFaq) shownDecor.add('faq');
  if (hasCta) shownDecor.add('cta');

  const bands = [
    (hasNotices || upcomingDrop || featuredGoods) && (
      <div key="top" className={classes.sections}>
        <TestModeNotice testMode={testMode} />
        {!online && (
          <Alert color={STATUS_COLOR.warning} title="You’re offline" role="status">
            This is the menu from your last visit. It may have changed.
          </Alert>
        )}
        {shop.paused && (
          <Alert color={STATUS_COLOR.info} title="Not taking orders right now" role="status">
            You can still look at the menu and message the baker about any good.
          </Alert>
        )}
        {upcomingDrop && <UpcomingDrop drop={upcomingDrop} categories={data.categories} />}
        {featuredGoods}
      </div>
    ),
    menuShown && (
      <Fragment key="menu">
        {openDrop
          ? openDrop.goods.length > 0
            ? <Menu data={data} actions={actions} drop={openDrop} />
            : emptyMenu('The drop’s menu is being baked. Check back soon.')
          : data.goods.length > 0
            ? <Menu data={data} actions={actions} />
            : emptyMenu('The menu is being baked. Check back soon.')}
      </Fragment>
    ),
    data.farmstand !== null && (
      <Section
        key="farmstand"
        id={SECTION_IDS.farmstand}
        title="Farmstand"
        eyebrow="First come, first served"
        photo={
          data.farmstand.photoUrl ? (
            <img src={photoAtWidth(data.farmstand.photoUrl, PHOTO_WIDTH.thumb)} alt="" loading="lazy" className={classes.farmstandPhoto} />
          ) : undefined
        }
      >
        <Suspense fallback={null}>
          <FarmstandBody farmstand={data.farmstand} open={farmstandOpen} categories={data.categories} />
        </Suspense>
      </Section>
    ),
    hasAbout && (
      <Section key="about" id={SECTION_IDS.about} title="About" eyebrow="Our story">
        <div className={shop.aboutImageUrl ? classes.about : undefined}>
          {shop.aboutImageUrl && <Image src={shop.aboutImageUrl} alt="" radius="lg" loading="lazy" />}
          <div className={classes.readable}>
            <Prose lead>{shop.aboutText}</Prose>
          </div>
        </div>
      </Section>
    ),
    shop.reviewsOn && <Reviews key="reviews" shopId={shopId} reviews={data.reviews} />,
    hasGallery && <Gallery key="gallery" photos={data.gallery} />,
    hasPolicies && (
      <Section key="policies" title="Policies">
        <div className={classes.readable}>
          <Prose>{shop.policiesText}</Prose>
        </div>
      </Section>
    ),
    hasFaq && (
      <Section key="faq" id={SECTION_IDS.faq} title="FAQ" eyebrow="Good to know">
        <Accordion classNames={{ control: classes.faqControl }}>
          {data.faq.map((item) => (
            <Accordion.Item key={item.faqId} value={item.faqId}>
              <Accordion.Control>
                <span className={`${classes.wrap} ${classes.faqQuestion}`}>{item.question}</span>
              </Accordion.Control>
              <Accordion.Panel>
                <Prose>{item.answer}</Prose>
              </Accordion.Panel>
            </Accordion.Item>
          ))}
        </Accordion>
      </Section>
    ),
    hasCta && <ContactPanel key="cta" shop={shop} />,
  ].filter((section) => section !== false);

  return (
    <DecorSides.Provider value={decorSides(shownDecor)}>
      {data.farmstand !== null && <FarmstandBanner open={farmstandOpen} />}
      <StoreHeader
        name={shop.name}
        logoUrl={shop.headerLogoUrl ?? shop.logoUrl}
        wide={!!shop.headerLogoUrl && shop.headerLogoUrl !== shop.logoUrl}
        darkLogoUrl={shop.headerLogoDarkUrl}
        darkWide={!!shop.headerLogoDarkUrl && shop.headerLogoDarkUrl !== shop.logoUrl}
        tint={shop.headerLogoMask && shop.headerLogoColor ? { mask: shop.headerLogoMask, color: shop.headerLogoColor } : undefined}
        darkTint={shop.headerLogoDarkMask && shop.headerLogoDarkColor ? { mask: shop.headerLogoDarkMask, color: shop.headerLogoDarkColor } : undefined}
        showName={shop.headerNameOn}
        links={jumps}
      />
      {openDrop ? (
        <DropHero
          drop={openDrop}
          coverUrl={shop.coverUrl}
          menuId={SECTION_IDS.menu}
          aboutId={hasAbout ? SECTION_IDS.about : undefined}
          location={shop.location}
          shopHeroIcons={shop.heroIcons}
          logoUrl={shop.logoUrl}
          heroLogoShape={shop.heroLogoShape}
        />
      ) : (
        <StoreHero
          shop={shop}
          ordering={data.ordering}
          menuId={menuShown && menuCount > 0 ? SECTION_IDS.menu : undefined}
          aboutId={hasAbout ? SECTION_IDS.about : undefined}
        />
      )}
      {/* Every band after the (plain) hero takes turns, raised first, whichever sections are hidden. */}
      {bands.map((section, index) => (
        <Band key={section.key} raised={index % 2 === 0} separator>
          {section}
        </Band>
      ))}
      <RequestBar data={data} cart={cart} onCartChange={setCart} dropCart={dropCart} onDropCartChange={setDropCart} />
      {goodSheet}
      <StorefrontFooter name={shop.name} band raised={bands.length % 2 === 0} contact={hasContact ? shop : undefined} details={shop.businessDetails} />
    </DecorSides.Provider>
  );
}
