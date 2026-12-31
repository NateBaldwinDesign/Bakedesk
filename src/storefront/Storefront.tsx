import { Fragment, lazy, Suspense, useEffect, useEffectEvent, useLayoutEffect, useState, type ReactNode } from 'react';
import {
  Accordion,
  Divider,
  Alert,
  Box,
  Anchor,
  Button,
  Group,
  Paper,
  Rating,
  Image,
  SimpleGrid,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { IconBuildingStore } from '@tabler/icons-react';
import { farmstandBannerText, farmstandNoticeBannerText, type FarmstandNotice } from '../logic/farmstandStatus';
import { FarmstandNoticeIcon } from '../components/FarmstandNoticeIcon';
import { Link, Navigate, useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router';
import { ApiError } from '../api/client';
import type { PastDrop, PublicDrop, PublicGood, StorefrontData } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { DropHero, dropDates } from './DropHero';
import { RequestBar } from './RequestBar';
import { useCart } from './useCart';
import { addToCart, addToDropCart } from './cart';
import { cartAnalytics } from './cartAnalytics';
import { analyticsItem, track, trackEcommerce } from '../analytics';
import { unitPrice } from '../logic/totals';
import { GoodCard, ShopLinkOrigin, useGoodLink } from './GoodCard';
import { landingPreview } from '../landing';
import { leaveFor } from '../leave';
import { SITE } from '../siteConfig';
import { blogHref, footerLinks, shopMenuPages, storyHref, type MenuLink } from '../siteMenu';
import { iconKindOf } from './goodLabels';
import type { GoodChoice } from './GoodSheet';
import { bookedOrders, goodAction, type GoodAction } from './goodAction';
import { filterMenu, goodsFilterOptions, menuSections, validGoodsFilter } from './menu';
import { useGoodsFilter } from './useGoodsFilter';
import { GoodsSearchFilters } from '../components/GoodsSearchFilters';
import { useStorefront } from './storefrontApi';
import { useTestMode } from './testMode';
import { TestModeNotice } from './TestModeNotice';
import { jumpTo, NAV_TARGET, StoreHeader } from './StoreHeader';
import { NEW_TAB, NewTabMark } from '../components/NewTabMark';
import { brandOf } from '../components/ShopBrand';
import { StoreHero } from './StoreHero';
import { PostCard } from './PostCard';
import { useShopIcon } from '../components/useShopIcon';
import classes from './Storefront.module.css';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';
import { usePreloadStorefrontCode } from './usePreloadStorefrontCode';
import { BakeryLoader, StorefrontLoader } from '../components/BakeryLoader';
import { useFarmstandOpen } from './useFarmstandOpen';
import { Band } from './Band';
import { OurStory } from './OurStory';
import { DecorSides, decorSides, SectionIcon, useDecorParallax, type DecorKey } from './decor';

export { Band };

const GoodSheet = lazy(() => import('./GoodSheet').then((module) => ({ default: module.GoodSheet })));
const FarmstandBody = lazy(() => import('./Farmstand'));
const FarmstandPreview = lazy(() => import('./Farmstand').then((module) => ({ default: module.FarmstandPreview })));
const ReviewForm = lazy(() => import('./ReviewForm').then((module) => ({ default: module.ReviewForm })));
const SpecialRequestForm = lazy(() => import('./SpecialRequestForm').then((module) => ({ default: module.SpecialRequestForm })));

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
  blog: 'blog',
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
  order = 2,
  children,
}: {
  id?: string;
  title: string;
  eyebrow?: string;
  /** 1 when the section is the page's main heading (the farmstand page has no hero, FS-PAGE-01). */
  order?: 1 | 2;
  /** A small round photo beside the heading (the farmstand's). */
  photo?: ReactNode;
  children: ReactNode;
}) {
  const head = (
    <div className={classes.sectionHead}>
      {eyebrow && <Text className={classes.eyebrow}>{eyebrow}</Text>}
      <Title order={order} className={`${classes.display} ${classes.sectionTitle}`}>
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

/** Goods grids (Featured, Menu, drops) use `.goodGrid`; the review and gallery grids keep these gaps. */
const GOOD_SPACING = { base: 'sm', sm: 'lg', lg: 'xl' };

function Prose({ children, lead = false }: { children: string; lead?: boolean }) {
  return <Text className={lead ? `${classes.prose} ${classes.lead}` : classes.prose}>{children}</Text>;
}

/**
 * The farmstand banner (K4, BANNER-02, D-157): a strip across the very top of the page that scrolls away with it
 * (D-098) and only says whether the farmstand is open, and why it's closed while a closed notice is on (FS-NOTICE-01).
 * Tapping it jumps down to the farmstand on this page (`here`), or opens the farmstand page while a drop is open
 * (`page`, SITE-01). It links nowhere while an open drop hides the farmstand (SF-DROP-FARMSTAND-01).
 */
function FarmstandBanner({
  open,
  notice,
  link,
  pageTo = '/farmstand',
}: {
  open: boolean;
  notice: FarmstandNotice | null;
  link: 'here' | 'page' | null;
  /** Where `page` goes: the landing page sends it to wherever the farmstand is on the shop (SITE-04). */
  pageTo?: string;
}) {
  const content = (
    <>
      {notice ? (
        <FarmstandNoticeIcon icon={notice.icon} size={18} className={classes.stripIcon} />
      ) : (
        <IconBuildingStore size={18} stroke={1.75} aria-hidden="true" className={classes.stripIcon} />
      )}
      <span className={classes.stripText}>{notice ? farmstandNoticeBannerText(notice, new Date()) : farmstandBannerText(open)}</span>
    </>
  );
  return (
    <div className={classes.strip} data-open={open} data-notice={notice ? true : undefined} role="status" aria-label="Farmstand">
      <div className={classes.inner}>
        {link === 'page' ? (
          <UnstyledButton component={Link} to={pageTo} className={classes.stripButton}>
            {content}
          </UnstyledButton>
        ) : link === 'here' ? (
          <UnstyledButton className={classes.stripButton} onClick={() => jumpTo(SECTION_IDS.farmstand)}>
            {content}
          </UnstyledButton>
        ) : (
          <div className={classes.stripButton}>{content}</div>
        )}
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
function UpcomingDrop({ drop, categories, seeDrop }: { drop: PublicDrop; categories: StorefrontData['categories']; seeDrop?: string }) {
  const goodLink = useGoodLink();
  return (
    <Section id={SECTION_IDS.drop} title={drop.name} eyebrow="Coming soon">
      <Text fw={600} className={classes.wrap}>
        {dropDates(drop)}
      </Text>
      {drop.message && <Prose lead>{drop.message}</Prose>}
      {seeDrop !== undefined && (
        <Group>
          <Button component={Link} to={seeDrop}>
            See the drop
          </Button>
        </Group>
      )}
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

/** On the farmstand page, the way back to the open drop (SITE-01). */
function DropCallout({ drop, to = '/', id }: { drop: PublicDrop; to?: string; id?: string }) {
  const title = `${drop.name} is taking orders`;
  return (
    <Section id={id} title={title} eyebrow="Now taking orders">
      <Text fw={600} className={classes.wrap}>
        {dropDates(drop)}
      </Text>
      <Group>
        <Button component={Link} to={to}>
          See the drop
        </Button>
      </Group>
    </Section>
  );
}

/** Where the customer was on each page (shop, Farmstand, a drop, the landing page), for coming back to it. */
const savedScroll = new Map<string, number>();

/** The request form's Back to the menu link: it returns to the menu where the customer left it (BK-08). */
export const BACK_TO_MENU = { backToMenu: true } as const;

/**
 * Opening another page starts at the top (SCROLL-01); Back, or Back to the menu from the request form, puts the
 * customer where they were on that page (BK-08). A link to a section (#about) is left to the section jump.
 */
function useMenuScroll(ready: boolean) {
  const navigationType = useNavigationType();
  const { pathname, hash, state } = useLocation();
  const returning = navigationType === 'POP' || (state as { backToMenu?: boolean } | null)?.backToMenu === true;
  useLayoutEffect(() => {
    if (!ready) return undefined;
    const saved = savedScroll.get(pathname) ?? 0;
    if (returning) {
      if (saved > 0) window.scrollTo(0, saved);
    } else if (!hash) {
      window.scrollTo(0, 0);
    }
    const save = () => {
      savedScroll.set(pathname, window.scrollY);
    };
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
    // Only once the menu is on screen, and again for each new page; a later navigation type change must not jump it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pathname]);
}

/** The menu keeps the baker's category order while customers narrow its goods. */
function Menu({
  data,
  actions,
  drop,
}: {
  data: StorefrontData;
  actions: ReadonlyMap<string, GoodAction>;
  /** An open drop's menu lists only its goods, each opening the drop's own order (DR-01). An ended drop's goods can't be opened (SITE-02). */
  drop?: PublicDrop | PastDrop;
}) {
  const ended = drop?.state === 'closed';
  const sections = menuSections(data.categories, drop ? drop.goods : data.goods);
  const [filter, setFilter] = useGoodsFilter('menu');
  const goodLink = useGoodLink();
  const options = goodsFilterOptions(sections);
  const active = validGoodsFilter(filter, options);
  const shown = filterMenu(sections, active, data.tags);
  const shownCount = shown.reduce((sum, section) => sum + section.goods.length, 0);
  return (
    <Section id={SECTION_IDS.menu} title="Menu" eyebrow={drop ? 'In this drop' : 'Everything we bake'}>
      <GoodsSearchFilters section="the menu" value={active} onChange={setFilter} options={options} count={shownCount} />
      {shown.map((section) => (
        <Stack key={section.categoryId || 'more'} gap="xs">
          {sections.length > 1 && <Title order={3} mt="lg">{section.name}</Title>}
          {section.description && <Prose>{section.description}</Prose>}
          <Box className={classes.goodGrid} mt="xs">
            {section.goods.map((good) => (
              <GoodCard
                key={good.goodId}
                good={good}
                iconKind={iconKindOf(good, data.categories)}
                action={drop ? undefined : actions.get(good.goodId)}
                to={ended ? undefined : goodLink(good.goodId, drop?.dropId)}
                {...(ended ? { note: null, soldOut: false } : {})}
              />
            ))}
          </Box>
        </Stack>
      ))}
    </Section>
  );
}

function AboutSection({ shop, storyUrl }: { shop: StorefrontData['shop']; storyUrl: string }) {
  return (
    <Section id={SECTION_IDS.about} title="About" eyebrow="Who we are">
      <OurStory aboutText={shop.aboutText} aboutImageUrl={shop.aboutImageUrl} storyUrl={storyUrl} newTab />
    </Section>
  );
}

/** The landing page's short menu: a few goods, each opening on the shop, and the way to the whole menu (SITE-04). */
function MenuPreview({
  goods,
  categories,
  actions,
  menuTo,
}: {
  goods: readonly PublicGood[];
  categories: StorefrontData['categories'];
  actions: ReadonlyMap<string, GoodAction>;
  menuTo: string;
}) {
  const goodLink = useGoodLink();
  return (
    <Section id={SECTION_IDS.menu} title="Menu" eyebrow="Everything we bake">
      <Box className={classes.goodGrid}>
        {goods.map((good) => (
          <GoodCard key={good.goodId} good={good} iconKind={iconKindOf(good, categories)} action={actions.get(good.goodId)} to={goodLink(good.goodId)} />
        ))}
      </Box>
      <Group>
        <Button component={Link} to={menuTo} variant="light">
          See everything
        </Button>
      </Group>
    </Section>
  );
}

/** The newest blog posts on the landing page (BLOG-03); the blog lives on this same domain, so links stay relative. */
function LatestPosts({ posts }: { posts: NonNullable<StorefrontData['blogLatest']> }) {
  return (
    <Section id={SECTION_IDS.blog} title="From the blog" eyebrow="Stories and recipes">
      <Box className={classes.goodGrid}>
        {posts.map((post) => (
          <PostCard key={post.slug} post={post} newTab />
        ))}
      </Box>
      <Group>
        <Button component="a" href="/blog/" variant="light" {...NEW_TAB}>
          Read the blog
          <NewTabMark />
        </Button>
      </Group>
    </Section>
  );
}

/** Reviews the baker picked, best first, and a Write a review button (SF-R10). */
function Reviews({ shopId, reviews }: { shopId: string; reviews: StorefrontData['reviews'] }) {
  // The thank-you email links here with the form already open (`?review=1`, DELIVERY-01).
  const [params, setParams] = useSearchParams();
  const linked = params.get('review') === '1';
  const [writing, setWriting] = useState(linked);
  const [opened, setOpened] = useState(linked);
  const open = () => {
    setWriting(true);
    setOpened(true);
  };
  const close = () => {
    setOpened(false);
    if (!linked) return;
    setParams(
      (current) => {
        current.delete('review');
        return current;
      },
      { replace: true, preventScrollReset: true },
    );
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
          <ReviewForm shopId={shopId} opened={opened} onClose={close} />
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
          <Anchor
            key={link.url}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track('social_click', { link_label: link.label, link_url: link.url })}
          >
            {link.label}
          </Anchor>
        ))}
      </Stack>
    </Section>
  );
}

function FooterLine({ name, component, links = [] }: { name: string; component?: 'footer'; links?: readonly MenuLink[] }) {
  return (
    <Group component={component} justify="space-between" wrap="wrap" gap="sm">
      <Text size="sm" c="dimmed" className={classes.wrap}>
        © {new Date().getFullYear()} {name}
      </Text>
      <Group gap="lg" wrap="wrap">
        {links.map((link) =>
          link.internal ? (
            <Anchor key={link.label} component={Link} to={link.href} size="sm">
              {link.label}
            </Anchor>
          ) : (
            <Anchor key={link.label} href={link.href} size="sm" {...(link.newTab ? NEW_TAB : {})}>
              {link.label}
              {link.newTab && <NewTabMark />}
            </Anchor>
          ),
        )}
        {/* A full page load, so the customer pages' Google tag never runs in the admin (D-206). */}
        <Anchor component={Link} to="/admin" reloadDocument size="sm">
          Baker sign-in
        </Anchor>
      </Group>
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
  links,
}: {
  name: string;
  /** The site's footer links (FOOTER-01); without them, only Baker sign-in shows. */
  links?: readonly MenuLink[];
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
        <FooterLine name={name} links={links} />
      </Band>
    );
  }
  return (
    <>
      <Divider my="section" />
      <FooterLine name={name} component="footer" links={links} />
    </>
  );
}


/** The special request panel. The baker can reword it or turn it off (SF-R06); blank fields keep these words. */
function ContactPanel({ shopId, shop }: { shopId: string; shop: StorefrontData['shop'] }) {
  const [writing, setWriting] = useState(false);
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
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
        <Button size="lg" className={classes.ctaButton} onClick={() => { setWriting(true); setOpened(true); }}>
          {shop.ctaButton.trim() || 'Get in touch'}
        </Button>
      </section>
      {writing && (
        <Suspense fallback={opened ? <BakeryLoader compact label="Opening the request form…" /> : null}>
          <SpecialRequestForm shopId={shopId} opened={opened} onClose={close} />
        </Suspense>
      )}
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

/** Tells Google Analytics which good a customer opened (D-206). */
function useTrackViewItem(data: StorefrontData | undefined, shown: { goodId: string; dropId: string | null; inPersonOnly: boolean } | null) {
  const choice = data && shown ? chooseGood(data, shown) : null;
  const viewed = choice ? `${choice.drop?.dropId ?? ''}/${choice.good.goodId}` : '';
  const viewItem = useEffectEvent(() => {
    if (!choice) return;
    const price = unitPrice(choice.good);
    trackEcommerce('view_item', {
      items: [analyticsItem({ good: choice.good, qty: 1, unitPrice: price })],
      ...(price === null ? {} : { valueCents: price }),
    });
  });
  useEffect(() => {
    if (viewed) viewItem();
  }, [viewed]);
}

/**
 * The storefront's content (plan Section 10.1). Sections with nothing to show are hidden. `page="farmstand"` is the
 * farmstand's own page while a drop is open (SITE-01); at any other time it sends visitors to the home page.
 */
export function Storefront({
  shopId,
  fallbackName,
  page = 'home',
  shopOrigin = '',
  openDropRedirect = null,
}: {
  shopId: string;
  fallbackName: string;
  page?: 'home' | 'farmstand' | 'drop' | 'landing';
  /** The landing page's links go to the shop at this address; empty while it's previewed on the shop itself (SITE-04). */
  shopOrigin?: string;
  /** While a drop is open, the landing page sends visitors here instead (SITE-04). */
  openDropRedirect?: string | null;
}) {
  const slug = useParams().slug ?? '';
  const { data, error, isPending, refetch, isFetching, liveChecked } = useStorefront(shopId, undefined, page === 'drop' ? slug : null);
  const leaving = page === 'landing' && openDropRedirect !== null && data?.drops?.[0]?.state === 'open' ? openDropRedirect : null;
  useEffect(() => {
    if (leaving !== null) leaveFor(leaving);
  }, [leaving]);
  const { online } = useNetwork();
  const [cart, setCart] = useCart(shopId);
  const [dropCart, setDropCart] = useCart(shopId, 'drop');
  useShopIcon(data?.shop.logoUrl ?? '');
  useMenuScroll(data !== undefined);
  usePreloadStorefrontCode(data !== undefined);
  useDecorParallax();
  const goodLink = useGoodLink();
  const sheet = useGoodSheet();
  useTrackViewItem(data, sheet.shown);
  const farmstandOpen = useFarmstandOpen(data?.farmstand?.openUntil ?? '');
  const notice = data?.farmstand?.notice ?? null;
  const noticeOn = useFarmstandOpen(notice?.until ?? '');
  const farmstandNotice = !farmstandOpen && noticeOn ? notice : null;
  const testLinkGone = useTestMode().expired;
  const navigate = useNavigate();

  if (isPending) {
    return <StorefrontLoader />;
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
  // While a drop is open, the home page shows only the drop; the farmstand has its own page (SITE-01, K4).
  const standPage = openDrop !== undefined && !openDrop.hideFarmstand && data.farmstand !== null;
  if (page === 'farmstand' && !standPage) return <Navigate to="/" replace />;
  // A drop's own address shows the drop like the home page; an ended drop says so (SITE-02).
  const pastDrop = page === 'drop' && drop?.slug !== slug ? data.pastDrops?.find((past) => past.slug === slug) : undefined;
  if (page === 'drop' && drop?.slug !== slug && !pastDrop) {
    // A copy saved on this device may predate the drop; wait for the shop's answer before sending visitors home.
    if (!liveChecked) return <StorefrontLoader />;
    return <Navigate to="/" replace />;
  }
  const farmstand = page === 'farmstand' || !openDrop ? data.farmstand : null;
  // The open drop's page keeps a short farmstand section where the farmstand used to be, leading to its page (FS-DROP-01).
  const standPreview = page !== 'farmstand' && standPage ? data.farmstand : null;
  // The shop's menu jumps to sections on the page and ends with Blog, in a new tab (NAV-03, D-259).
  const blog = blogHref(SITE, shopOrigin !== '');
  const storyUrl = storyHref(blog, data.blogPages);
  const footer = footerLinks({ site: 'shop', shopOrigin, blog, storyUrl });
  const menu = { pages: shopMenuPages(blog), onFollow: (href: string) => void navigate(href) };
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
    { id: SECTION_IDS.farmstand, label: 'Farmstand', show: farmstand !== null || standPreview !== null },
    { id: SECTION_IDS.about, label: 'About', show: hasAbout },
    { id: SECTION_IDS.reviews, label: 'Reviews', show: shop.reviewsOn && data.reviews.length > 0 },
    { id: SECTION_IDS.faq, label: 'FAQ', show: hasFaq },
    { id: SECTION_IDS.contact, label: 'Contact', show: hasContact },
  ].filter((jump) => jump.show);

  const testMode = data.testMode === true;
  const hasNotices = !online || shop.paused || testMode || testLinkGone;
  const hasCta = shop.ctaOn;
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
          const added = cartAnalytics([item], itsDrop ? itsDrop.goods : data.goods);
          trackEcommerce('add_to_cart', added, { order_kind: itsDrop ? 'drop' : 'menu' });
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

  const notices = (
    <>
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
    </>
  );
  const farmstandShown = farmstand ?? standPreview;
  const farmstandSection = farmstandShown !== null && (
    <Section
      key="farmstand"
      id={SECTION_IDS.farmstand}
      order={page === 'farmstand' ? 1 : 2}
      title="Farmstand"
      eyebrow="First come, first served"
      photo={
        farmstandShown.photoUrl ? (
          <img src={photoAtWidth(farmstandShown.photoUrl, PHOTO_WIDTH.thumb)} alt="" loading="lazy" className={classes.farmstandPhoto} />
        ) : undefined
      }
    >
      <Suspense fallback={null}>
        {farmstand ? (
          <FarmstandBody farmstand={farmstand} open={farmstandOpen} notice={farmstandNotice} categories={data.categories} tags={data.tags} />
        ) : (
          <FarmstandPreview farmstand={farmstandShown} open={farmstandOpen} notice={farmstandNotice} categories={data.categories} />
        )}
      </Suspense>
    </Section>
  );
  const requestBar = (
    <RequestBar data={data} cart={cart} onCartChange={setCart} dropCart={dropCart} onDropCartChange={setDropCart} />
  );

  if (pastDrop) {
    return (
      <>
        <FarmstandBanner open={farmstandOpen} notice={farmstandNotice} link={null} />
        <StoreHeader
          name={shop.name}
          {...brandOf(shop)}
          {...menu}
          links={[
            { id: SECTION_IDS.menu, label: 'Menu', show: pastDrop.goods.length > 0 },
            { id: SECTION_IDS.contact, label: 'Contact', show: hasContact },
          ].filter((jump) => jump.show)}
        />
        <DropHero
          drop={pastDrop}
          current={drop?.slug ? drop : undefined}
          coverUrl={shop.coverUrl}
          menuId={SECTION_IDS.menu}
          location={shop.location}
          shopHeroIcons={shop.heroIcons}
          logoUrl={shop.logoUrl}
          heroLogoShape={shop.heroLogoShape}
        />
        {pastDrop.goods.length > 0 && (
          <Band raised separator>
            <Menu data={data} actions={actions} drop={pastDrop} />
          </Band>
        )}
        <StorefrontFooter name={shop.name} band raised={pastDrop.goods.length === 0} contact={hasContact ? shop : undefined} details={shop.businessDetails} links={footer} />
      </>
    );
  }

  if (page === 'landing') {
    if (leaving !== null) return <StorefrontLoader />;
    const preview = sections.menu ? landingPreview(data.goods, SITE.landingMenuPreview) : [];
    const dropTo = (shown: PublicDrop) => `${shopOrigin}${shown.slug ? `/drops/${shown.slug}` : '/'}`;
    const landingDecor = new Set<DecorKey>();
    if (preview.length > 0) landingDecor.add('menu');
    if (upcomingDrop) landingDecor.add('drop');
    if (hasAbout) landingDecor.add('about');
    if (hasGallery) landingDecor.add('gallery');
    const latest = data.blogLatest ?? [];
    const landingJumps = [
      { id: SECTION_IDS.drop, label: 'Coming soon', show: upcomingDrop !== undefined },
      { id: SECTION_IDS.menu, label: 'Menu', show: preview.length > 0 },
      { id: SECTION_IDS.blog, label: 'From the blog', show: latest.length > 0 },
      { id: SECTION_IDS.about, label: 'About', show: hasAbout },
      { id: SECTION_IDS.contact, label: 'Contact', show: hasContact },
    ].filter((jump) => jump.show);
    const landingBands = [
      (hasNotices || openDrop !== undefined || upcomingDrop !== undefined) && (
        <div key="top" className={classes.sections}>
          {notices}
          {openDrop && <DropCallout drop={openDrop} to={dropTo(openDrop)} />}
          {upcomingDrop && <UpcomingDrop drop={upcomingDrop} categories={data.categories} seeDrop={dropTo(upcomingDrop)} />}
        </div>
      ),
      preview.length > 0 && (
        <MenuPreview key="menu" goods={preview} categories={data.categories} actions={actions} menuTo={`${shopOrigin}/`} />
      ),
      latest.length > 0 && <LatestPosts key="blog" posts={latest} />,
      hasAbout && <AboutSection key="about" shop={shop} storyUrl={storyUrl} />,
      hasGallery && <Gallery key="gallery" photos={data.gallery} />,
    ].filter((section) => section !== false);
    return (
      <ShopLinkOrigin.Provider value={shopOrigin}>
        <DecorSides.Provider value={decorSides(landingDecor)}>
          {data.farmstand !== null && (
            <FarmstandBanner
              open={farmstandOpen}
              notice={farmstandNotice}
              link={farmstand !== null || standPage ? 'page' : null}
              pageTo={`${shopOrigin}${standPage ? '/farmstand' : '/'}`}
            />
          )}
          <StoreHeader name={shop.name} {...brandOf(shop)} {...menu} links={landingJumps} />
          <StoreHero
            shop={shop}
            ordering={data.ordering}
            menuId={preview.length > 0 ? SECTION_IDS.menu : undefined}
            aboutId={hasAbout ? SECTION_IDS.about : undefined}
          />
          {landingBands.map((section, index) => (
            <Band key={section.key} raised={index % 2 === 0} separator>
              {section}
            </Band>
          ))}
          <StorefrontFooter name={shop.name} band raised={landingBands.length % 2 === 0} contact={hasContact ? shop : undefined} details={shop.businessDetails} links={footer} />
        </DecorSides.Provider>
      </ShopLinkOrigin.Provider>
    );
  }

  if (page === 'farmstand' && openDrop && farmstandSection) {
    // No hero: the farmstand comes first, then the way to the open drop and About (FS-PAGE-01).
    const standDecor = new Set<DecorKey>(['farmstand']);
    if (hasAbout) standDecor.add('about');
    const standBands = [
      <div key="stand" className={classes.sections}>
        {notices}
        {farmstandSection}
      </div>,
      <DropCallout key="drop" drop={openDrop} id={SECTION_IDS.drop} />,
      hasAbout && <AboutSection key="about" shop={shop} storyUrl={storyUrl} />,
    ].filter((section) => section !== false);
    return (
      <DecorSides.Provider value={decorSides(standDecor)}>
        <FarmstandBanner open={farmstandOpen} notice={farmstandNotice} link="here" />
        <StoreHeader
          name={shop.name}
          {...brandOf(shop)}
          {...menu}
          links={[
            { id: SECTION_IDS.farmstand, label: 'Farmstand', show: true },
            { id: SECTION_IDS.drop, label: 'Drop', show: true },
            { id: SECTION_IDS.about, label: 'About', show: hasAbout },
            { id: SECTION_IDS.contact, label: 'Contact', show: hasContact },
          ].filter((jump) => jump.show)}
        />
        {standBands.map((section, index) => (
          <Band key={section.key} raised={index % 2 === 0} separator>
            {section}
          </Band>
        ))}
        {requestBar}
        {goodSheet}
        <StorefrontFooter name={shop.name} band raised={standBands.length % 2 === 0} contact={hasContact ? shop : undefined} details={shop.businessDetails} links={footer} />
      </DecorSides.Provider>
    );
  }

  const shownDecor = new Set<DecorKey>();
  if (menuShown) shownDecor.add('menu');
  if (farmstandShown) shownDecor.add('farmstand');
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
        {notices}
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
    farmstandSection,
    hasAbout && <AboutSection key="about" shop={shop} storyUrl={storyUrl} />,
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
    hasCta && <ContactPanel key="cta" shopId={shopId} shop={shop} />,
  ].filter((section) => section !== false);

  return (
    <DecorSides.Provider value={decorSides(shownDecor)}>
      {data.farmstand !== null && (
        <FarmstandBanner open={farmstandOpen} notice={farmstandNotice} link={farmstand !== null ? 'here' : standPage ? 'page' : null} />
      )}
      <StoreHeader name={shop.name} {...brandOf(shop)} {...menu} links={jumps} />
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
      {requestBar}
      {goodSheet}
      <StorefrontFooter name={shop.name} band raised={bands.length % 2 === 0} contact={hasContact ? shop : undefined} details={shop.businessDetails} links={footer} />
    </DecorSides.Provider>
  );
}
