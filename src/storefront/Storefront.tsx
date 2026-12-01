import { lazy, Suspense, useState, type ReactNode } from 'react';
import {
  Accordion,
  Divider,
  Alert,
  Anchor,
  AspectRatio,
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
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import type { PublicGood, StorefrontData } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { formatCents } from '../components/formatMoney';
import { addToCart, cartEstimate, cartLines } from './cart';
import { useCart } from './useCart';
import { GoodCard } from './GoodCard';
import { menuSections } from './menu';
import { useStorefront } from './storefrontApi';
import classes from './Storefront.module.css';

const SECTION_IDS = { menu: 'menu', about: 'about', faq: 'faq', contact: 'contact' } as const;

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <Stack component="section" id={id} gap="sm" className={classes.section} aria-label={title}>
      <Title order={2}>{title}</Title>
      {children}
    </Stack>
  );
}

function Prose({ children }: { children: string }) {
  return <Text className={classes.prose}>{children}</Text>;
}

const jumpTo = (id: string) => document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });

function Header({ shop }: { shop: StorefrontData['shop'] }) {
  return (
    <Stack component="header" gap="sm">
      {shop.coverUrl && (
        <AspectRatio ratio={16 / 9}>
          <Image src={shop.coverUrl} alt="" radius="md" />
        </AspectRatio>
      )}
      <Group gap="sm" wrap="nowrap">
        {shop.logoUrl && <Image src={shop.logoUrl} alt="" w={56} h={56} radius="md" />}
        <Stack gap={2}>
          <Title order={1} className={classes.wrap}>
            {shop.name}
          </Title>
          {shop.tagline && (
            <Text c="dimmed" className={classes.wrap}>
              {shop.tagline}
            </Text>
          )}
        </Stack>
      </Group>
    </Stack>
  );
}

const GoodSheet = lazy(() => import('./RequestSheets').then((module) => ({ default: module.GoodSheet })));
const CartSheet = lazy(() => import('./RequestSheets').then((module) => ({ default: module.CartSheet })));

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** “Your request · 3 items · about $36.00”, stuck to the bottom of the screen while the request has items. */
function CartBar({ count, total, onOpen }: { count: number; total: number; onOpen: () => void }) {
  const parts = ['Your request', plural(count, 'item'), ...(total > 0 ? [`about ${formatCents(total)}`] : [])];
  return (
    <div className={classes.cartBar}>
      <Button fullWidth size="lg" onClick={onOpen}>
        {parts.join(' · ')}
      </Button>
    </div>
  );
}

function Menu({ data, onOpen }: { data: StorefrontData; onOpen: (good: PublicGood) => void }) {
  const sections = menuSections(data.categories, data.goods);
  const [chosen, setChosen] = useState('all');
  const shown = chosen === 'all' ? sections : sections.filter((section) => section.categoryId === chosen);
  return (
    <Section id={SECTION_IDS.menu} title="Menu">
      {sections.length > 1 && (
        <Chip.Group value={chosen} onChange={setChosen}>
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
      {shown.map((section) => (
        <Stack key={section.categoryId || 'more'} gap="xs">
          {sections.length > 1 && <Title order={3}>{section.name}</Title>}
          {section.description && <Prose>{section.description}</Prose>}
          <SimpleGrid cols={2} spacing="sm">
            {section.goods.map((good) => (
              <GoodCard key={good.goodId} good={good} onOpen={onOpen} />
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

/** Shop name and a small Baker sign-in link (plan Section 10.1). */
export function StorefrontFooter({ name }: { name: string }) {
  return (
    <>
      <Divider my="xl" />
      <Group component="footer" justify="space-between" wrap="nowrap">
        <Text size="sm" c="dimmed" className={classes.wrap}>
          {name}
        </Text>
        <Anchor component={Link} to="/admin" size="sm">
          Baker sign-in
        </Anchor>
      </Group>
    </>
  );
}

function Loading() {
  return (
    <Stack gap="md" aria-busy="true" aria-label="Loading the menu">
      <Skeleton h={32} w="60%" />
      <Skeleton h={16} w="40%" />
      <SimpleGrid cols={2} spacing="sm">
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
  const [openGood, setOpenGood] = useState<PublicGood | null>(null);
  const [cartOpen, setCartOpen] = useState(false);

  if (isPending) {
    return (
      <>
        <Loading />
        <StorefrontFooter name={fallbackName} />
      </>
    );
  }
  if (!data) {
    const message = error instanceof ApiError ? error.friendly : 'Something went wrong.';
    return (
      <>
        <Stack gap="md">
          <Title order={1}>We couldn’t load the menu</Title>
          <Text>{message}</Text>
          <Button onClick={() => void refetch()} loading={isFetching} w="fit-content">
            Try again
          </Button>
        </Stack>
        <StorefrontFooter name={fallbackName} />
      </>
    );
  }

  const { shop } = data;
  const estimate = cartEstimate(cartLines(cart, data.goods));
  const featured = data.goods.filter((good) => good.featured);
  const hasContact = shop.contactEmail !== '' || shop.contactPhone !== '' || shop.socialLinks.length > 0;
  const jumps = [
    { id: SECTION_IDS.menu, label: 'Menu', show: data.goods.length > 0 },
    { id: SECTION_IDS.about, label: 'About', show: shop.aboutText.trim() !== '' },
    { id: SECTION_IDS.faq, label: 'FAQ', show: data.faq.length > 0 },
    { id: SECTION_IDS.contact, label: 'Contact', show: hasContact },
  ].filter((jump) => jump.show);

  return (
    <>
      <Stack gap="xl">
        <Header shop={shop} />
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
          <Alert color={STATUS_COLOR.info} title="Not taking requests right now" role="status">
            You can still look at the menu. Check back soon.
          </Alert>
        )}
        {jumps.length > 1 && (
          <Group component="nav" aria-label="On this page" gap="xs">
            {jumps.map((jump) => (
              <Button key={jump.id} variant="light" size="compact-md" onClick={() => jumpTo(jump.id)}>
                {jump.label}
              </Button>
            ))}
          </Group>
        )}
        {featured.length > 0 && (
          <Section title="Featured">
            <SimpleGrid cols={2} spacing="sm">
              {featured.map((good) => (
                <GoodCard key={good.goodId} good={good} onOpen={setOpenGood} />
              ))}
            </SimpleGrid>
          </Section>
        )}
        {data.goods.length > 0 ? (
          <Menu data={data} onOpen={setOpenGood} />
        ) : (
          <Section id={SECTION_IDS.menu} title="Menu">
            <Text c="dimmed">The menu is being baked. Check back soon.</Text>
          </Section>
        )}
        {shop.aboutText.trim() !== '' && (
          <Section id={SECTION_IDS.about} title="About">
            {shop.aboutImageUrl && <Image src={shop.aboutImageUrl} alt="" radius="md" loading="lazy" />}
            <Prose>{shop.aboutText}</Prose>
          </Section>
        )}
        {shop.policiesText.trim() !== '' && (
          <Section title="Policies">
            <Prose>{shop.policiesText}</Prose>
          </Section>
        )}
        {data.faq.length > 0 && (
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
        {hasContact && <Contact shop={shop} />}
      </Stack>
      {estimate.count > 0 && <CartBar count={estimate.count} total={estimate.total} onOpen={() => setCartOpen(true)} />}
      <StorefrontFooter name={shop.name} />
      <Suspense fallback={null}>
        {openGood !== null && (
          <GoodSheet
            good={openGood}
            paused={shop.paused}
            onClose={() => setOpenGood(null)}
            onAdd={(item) => {
              setCart((current) => addToCart(current, item));
              setOpenGood(null);
            }}
          />
        )}
        {cartOpen && (
          <CartSheet opened cart={cart} goods={data.goods} paused={shop.paused} onClose={() => setCartOpen(false)} onChange={setCart} />
        )}
      </Suspense>
    </>
  );
}
