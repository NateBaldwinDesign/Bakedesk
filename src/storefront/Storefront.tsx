import { useEffect, type ReactNode } from 'react';
import {
  Accordion,
  Divider,
  Alert,
  Anchor,
  Button,
  Chip,
  Group,
  Image,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { Link, useNavigationType, useSearchParams } from 'react-router';
import { ApiError } from '../api/client';
import type { PublicDrop, PublicGood, StorefrontData } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { DropHero } from './DropHero';
import { RequestBar } from './RequestBar';
import { useCart } from './useCart';
import { GoodCard, goodPath } from './GoodCard';
import { bookedOrders, goodAction, type GoodAction } from './goodAction';
import { filterMenu, menuSections, type MenuFilter } from './menu';
import { useStorefront } from './storefrontApi';
import { NAV_TARGET, StoreHeader } from './StoreHeader';
import { useShopIcon } from '../components/useShopIcon';
import classes from './Storefront.module.css';

const SECTION_IDS = { drop: 'drop', featured: 'featured', menu: 'menu', about: 'about', faq: 'faq', contact: 'contact' } as const;

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <Stack component="section" id={id} gap="md" className={classes.section} aria-label={title} {...(id ? { [NAV_TARGET]: '' } : {})}>
      <Title order={2}>{title}</Title>
      {children}
    </Stack>
  );
}

/**
 * A full-width stripe of the page (D-076). Its background can fill the screen; its content stays within the
 * storefront's inner width. `raised` gives it the slightly different surface tone used to set it apart.
 */
export function Band({ children, raised = false, component = 'div' }: { children: ReactNode; raised?: boolean; component?: 'div' | 'footer' }) {
  const Tag = component;
  return (
    <Tag className={classes.band} data-raised={raised || undefined}>
      <div className={classes.inner}>{children}</div>
    </Tag>
  );
}

const GOOD_COLS = { base: 2, sm: 3, lg: 4 };
const GOOD_SPACING = { base: 'sm', sm: 'md', lg: 'xl' };

function Prose({ children }: { children: string }) {
  return <Text className={classes.prose}>{children}</Text>;
}

/** The hero image (SF-02, saved as the cover) runs edge to edge across the top of the page. An open drop shows its own hero instead. */
function Cover({ url }: { url: string }) {
  return (
    <div className={classes.cover}>
      <Image src={url} alt="" w="100%" h="100%" fit="cover" />
    </div>
  );
}

/** The tagline sits just under the sticky bar, so the bar itself stays short. */
function Tagline({ text }: { text: string }) {
  return (
    <Text c="dimmed" size="lg" className={classes.wrap}>
      {text}
    </Text>
  );
}

/**
 * A drop's goods (DR-01). An open drop's goods open their page, which adds them to the drop's order;
 * an upcoming drop's goods can be looked at but not ordered yet.
 */
function DropGoods({ drop, goods, id, title }: { drop: PublicDrop; goods: readonly PublicGood[]; id: string; title: string }) {
  const open = drop.state === 'open';
  return (
    <Section id={id} title={title}>
      <SimpleGrid cols={GOOD_COLS} spacing={GOOD_SPACING}>
        {goods.map((good) => (
          <GoodCard key={good.goodId} good={good} to={open ? goodPath(good.goodId, drop.dropId) : undefined} />
        ))}
      </SimpleGrid>
    </Section>
  );
}

/** The menu's filters live in the page address (`?category=…&tag=…`), so they are still set after visiting a good and coming back. */
function useMenuFilter(): [MenuFilter, (filter: MenuFilter) => void] {
  const [params, setParams] = useSearchParams();
  const filter: MenuFilter = { categoryId: params.get('category'), tagIds: params.getAll('tag') };
  const setFilter = (next: MenuFilter) =>
    setParams(
      [
        ...(next.categoryId === null ? [] : [['category', next.categoryId] as [string, string]]),
        ...next.tagIds.map((tagId): [string, string] => ['tag', tagId]),
      ],
      { replace: true, preventScrollReset: true },
    );
  return [filter, setFilter];
}

let savedScroll = 0;

/** Coming back from a good's page puts the customer where they were on the menu (BK-08). */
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
 * The menu, one part per category (BK-08). Customers can show one category and pick tags such as “Gluten free”;
 * a good must have every picked tag.
 */
function Menu({ data, actions }: { data: StorefrontData; actions: ReadonlyMap<string, GoodAction> }) {
  const sections = menuSections(data.categories, data.goods);
  const [filter, setFilter] = useMenuFilter();
  const tags = data.tags ?? [];
  const known = new Set(tags.map((tag) => tag.tagId));
  const active: MenuFilter = {
    categoryId: sections.some((section) => section.categoryId === filter.categoryId) ? filter.categoryId : null,
    tagIds: filter.tagIds.filter((tagId) => known.has(tagId)),
  };
  const shown = filterMenu(sections, active);
  const filtering = active.categoryId !== null || active.tagIds.length > 0;
  const clear = () => setFilter({ categoryId: null, tagIds: [] });
  return (
    <Section id={SECTION_IDS.menu} title="Menu">
      {(sections.length > 1 || tags.length > 0) && (
        <Stack gap="xs">
          {sections.length > 1 && (
            <Chip.Group
              value={active.categoryId ?? 'all'}
              onChange={(value) => setFilter({ ...active, categoryId: value === 'all' ? null : value })}
            >
              <Group gap="xs" role="group" aria-label="Show category">
                <Chip value="all">All</Chip>
                {sections.map((section) => (
                  <Chip key={section.categoryId || 'more'} value={section.categoryId}>
                    {section.name}
                  </Chip>
                ))}
              </Group>
            </Chip.Group>
          )}
          {tags.length > 0 && (
            <Chip.Group multiple value={[...active.tagIds]} onChange={(tagIds) => setFilter({ ...active, tagIds })}>
              <Group gap="xs" role="group" aria-label="Only show goods that are">
                {tags.map((tag) => (
                  <Chip key={tag.tagId} value={tag.tagId} variant="outline">
                    {tag.name}
                  </Chip>
                ))}
              </Group>
            </Chip.Group>
          )}
          {filtering && (
            <Button variant="subtle" onClick={clear} w="fit-content">
              Clear filters
            </Button>
          )}
        </Stack>
      )}
      {shown.length === 0 && <Text c="dimmed">No goods match these filters.</Text>}
      {shown.map((section) => (
        <Stack key={section.categoryId || 'more'} gap="xs">
          {sections.length > 1 && <Title order={3}>{section.name}</Title>}
          {section.description && <Prose>{section.description}</Prose>}
          <SimpleGrid cols={GOOD_COLS} spacing={GOOD_SPACING}>
            {section.goods.map((good) => (
              <GoodCard key={good.goodId} good={good} action={actions.get(good.goodId)} to={goodPath(good.goodId)} />
            ))}
          </SimpleGrid>
        </Stack>
      ))}
    </Section>
  );
}

function Contact({ shop }: { shop: StorefrontData['shop'] }) {
  return (
    <Section id={SECTION_IDS.contact} title="Contact">
      <Stack gap="xs">
        {shop.contactEmail && <Anchor href={`mailto:${shop.contactEmail}`}>{shop.contactEmail}</Anchor>}
        {shop.contactPhone && <Anchor href={`tel:${shop.contactPhone.replace(/[^\d+]/g, '')}`}>{shop.contactPhone}</Anchor>}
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
        {name}
      </Text>
      <Anchor component={Link} to="/admin" size="sm">
        Baker sign-in
      </Anchor>
    </Group>
  );
}

/** Shop name and a small Baker sign-in link (plan Section 10.1). `band` fills the screen width on the storefront page. */
export function StorefrontFooter({ name, band = false }: { name: string; band?: boolean }) {
  if (band) {
    return (
      <Band raised component="footer">
        <FooterLine name={name} />
      </Band>
    );
  }
  return (
    <>
      <Divider my="xl" />
      <FooterLine name={name} component="footer" />
    </>
  );
}

function Loading() {
  return (
    <Stack gap="md" aria-busy="true" aria-label="Loading the menu">
      <Skeleton h={32} w="60%" />
      <Skeleton h={16} w="40%" />
      <SimpleGrid cols={GOOD_COLS} spacing={GOOD_SPACING}>
        {[0, 1, 2, 3].map((n) => (
          <Skeleton key={n} h={140} />
        ))}
      </SimpleGrid>
    </Stack>
  );
}

/** The storefront's content (plan Section 10.1). Sections with nothing to show are hidden. */
export function Storefront({ shopId, fallbackName }: { shopId: string; fallbackName: string }) {
  const { data, error, isPending, refetch, isFetching } = useStorefront(shopId);
  const { online } = useNetwork();
  const [cart, setCart] = useCart(shopId);
  const [dropCart, setDropCart] = useCart(shopId, 'drop');
  useShopIcon(data?.shop.logoUrl ?? '');
  useMenuScroll(data !== undefined);

  if (isPending) {
    return (
      <>
        <Band>
          <Loading />
        </Band>
        <StorefrontFooter name={fallbackName} band />
      </>
    );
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
  // One drop at a time (DR-01). While it is open, it takes over the page's Featured items and Menu.
  const drop = data.drops?.[0];
  const openDrop = drop?.state === 'open' ? drop : undefined;
  const upcomingDrop = drop?.state === 'upcoming' ? drop : undefined;
  const featured = openDrop
    ? openDrop.goods.filter((good) => openDrop.featured.includes(good.goodId))
    : data.goods.filter((good) => good.featured);
  const menuCount = openDrop ? openDrop.goods.length : data.goods.length;
  const booked = bookedOrders(data.ordering);
  const actions = new Map(data.goods.map((good) => [good.goodId, goodAction(good, data.ordering, booked)]));
  const hasContact = shop.contactEmail !== '' || shop.contactPhone !== '' || shop.socialLinks.length > 0;
  const jumps = [
    { id: SECTION_IDS.drop, label: 'Coming soon', show: upcomingDrop !== undefined && upcomingDrop.goods.length > 0 },
    { id: SECTION_IDS.featured, label: 'Featured items', show: featured.length > 0 },
    { id: SECTION_IDS.menu, label: 'Menu', show: menuCount > 0 },
    { id: SECTION_IDS.about, label: 'About', show: shop.aboutText.trim() !== '' },
    { id: SECTION_IDS.faq, label: 'FAQ', show: data.faq.length > 0 },
    { id: SECTION_IDS.contact, label: 'Contact', show: hasContact },
  ].filter((jump) => jump.show);

  const hasAbout = shop.aboutText.trim() !== '';
  const hasPolicies = shop.policiesText.trim() !== '';
  const hasFaq = data.faq.length > 0;

  return (
    <>
      {shop.coverUrl && !openDrop && <Cover url={shop.coverUrl} />}
      <StoreHeader name={shop.name} logoUrl={shop.logoUrl} links={jumps} />
      {drop && <DropHero drop={drop} target={openDrop ? SECTION_IDS.menu : SECTION_IDS.drop} />}
      <Band>
      <div className={classes.sections}>
        {shop.tagline && <Tagline text={shop.tagline} />}
        {!online && (
          <Alert color={STATUS_COLOR.warning} title="You’re offline" role="status">
            This is the menu from your last visit. It may have changed.
          </Alert>
        )}
        {shop.announcement && (
          <Alert title="News" role="status">
            <Text className={classes.prose}>{shop.announcement}</Text>
          </Alert>
        )}
        {shop.paused && (
          <Alert color={STATUS_COLOR.info} title="Not taking orders right now" role="status">
            You can still look at the menu and message the baker about any good.
          </Alert>
        )}
        {upcomingDrop && upcomingDrop.goods.length > 0 && (
          <DropGoods drop={upcomingDrop} goods={upcomingDrop.goods} id={SECTION_IDS.drop} title="Coming in this drop" />
        )}
        {openDrop ? (
          <>
            {featured.length > 0 && (
              <DropGoods drop={openDrop} goods={featured} id={SECTION_IDS.featured} title="Featured items" />
            )}
            {openDrop.goods.length > 0 ? (
              <DropGoods drop={openDrop} goods={openDrop.goods} id={SECTION_IDS.menu} title="Menu" />
            ) : (
              <Section id={SECTION_IDS.menu} title="Menu">
                <Text c="dimmed">The drop’s menu is being baked. Check back soon.</Text>
              </Section>
            )}
          </>
        ) : (
          <>
            {featured.length > 0 && (
              <Section id={SECTION_IDS.featured} title="Featured items">
                <SimpleGrid cols={GOOD_COLS} spacing={GOOD_SPACING}>
                  {featured.map((good) => (
                    <GoodCard key={good.goodId} good={good} action={actions.get(good.goodId)} to={goodPath(good.goodId)} />
                  ))}
                </SimpleGrid>
              </Section>
            )}
            {data.goods.length > 0 ? (
              <Menu data={data} actions={actions} />
            ) : (
              <Section id={SECTION_IDS.menu} title="Menu">
                <Text c="dimmed">The menu is being baked. Check back soon.</Text>
              </Section>
            )}
          </>
        )}
      </div>
      </Band>
      {hasAbout && (
        <Band raised>
          <Section id={SECTION_IDS.about} title="About">
            <SimpleGrid cols={{ base: 1, sm: shop.aboutImageUrl ? 2 : 1 }} spacing="xl">
              {shop.aboutImageUrl && <Image src={shop.aboutImageUrl} alt="" radius="lg" loading="lazy" />}
              <div className={classes.readable}>
                <Prose>{shop.aboutText}</Prose>
              </div>
            </SimpleGrid>
          </Section>
        </Band>
      )}
      {(hasPolicies || hasFaq || hasContact) && (
        <Band>
          <div className={classes.info}>
            {(hasPolicies || hasFaq) && (
              <Stack gap="xl">
                {hasPolicies && (
                  <Section title="Policies">
                    <Prose>{shop.policiesText}</Prose>
                  </Section>
                )}
                {hasFaq && (
                  <Section id={SECTION_IDS.faq} title="FAQ">
                    <Accordion variant="separated">
                      {data.faq.map((item) => (
                        <Accordion.Item key={item.faqId} value={item.faqId}>
                          <Accordion.Control>
                            <span className={classes.wrap}>{item.question}</span>
                          </Accordion.Control>
                          <Accordion.Panel>
                            <Prose>{item.answer}</Prose>
                          </Accordion.Panel>
                        </Accordion.Item>
                      ))}
                    </Accordion>
                  </Section>
                )}
              </Stack>
            )}
            {hasContact && <Contact shop={shop} />}
          </div>
        </Band>
      )}
      <RequestBar data={data} cart={cart} onCartChange={setCart} dropCart={dropCart} onDropCartChange={setDropCart} />
      <StorefrontFooter name={shop.name} band />
    </>
  );
}
