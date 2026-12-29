/**
 * The blog front page's hero (BLOG-20, D-242): the blog's own eyebrow, heading, words, photo, icons and buttons, in the
 * storefront hero's look, on the page's background or the post headings' accent tint (HOME-BG-01). It never borrows the shop's hero words, photo, logo or icons. Built into plain HTML, so the
 * icons are drawn here directly and the buttons are plain links.
 */
import { Button, Group, Text, Title } from '@mantine/core';
import { DEFAULT_BLOG_HOME_HEADING, isHttpsUrl, type PublicBlogHome, type PublicBlogHomeButton } from '../logic/blogContracts';
import HeroArcIcons from '../storefront/HeroArcIcons';
import classes from '../storefront/Storefront.module.css';
import { categoryHref } from './categoryParts';
import { NEW_TAB, NewTabMark } from '../components/NewTabMark';

export const BLOG_LATEST_ID = 'blog-latest';

export interface BlogHeroTargets {
  /** The shop's address, for a button that goes to the shop. */
  shopUrl: string;
  /** Category address names that have a page, so a button never points at a missing page. */
  categorySlugs: readonly string[];
  /** False when there are no posts yet, so "See what's new" has nothing to jump to. */
  hasLatest: boolean;
}

/** Where a button goes, or null when it has no words or nowhere to go. */
export function blogHeroHref(button: PublicBlogHomeButton, targets: BlogHeroTargets): string | null {
  if (button.label.trim() === '') return null;
  switch (button.destination) {
    case 'category':
      return targets.categorySlugs.includes(button.categorySlug) ? categoryHref(button.categorySlug) : null;
    case 'latest':
      return targets.hasLatest ? `#${BLOG_LATEST_ID}` : null;
    case 'shop':
      return targets.shopUrl || null;
    case 'web':
      return isHttpsUrl(button.url) ? button.url : null;
  }
}

function Arc({ size, icons }: { size: 'wide' | 'narrow'; icons: PublicBlogHome['icons'] }) {
  if (icons.length === 0) return null;
  return (
    <div className={`${classes.decor} ${classes.heroArc}`} data-arc={size} aria-hidden>
      <HeroArcIcons icons={icons} />
    </div>
  );
}

export function BlogHero({ home, targets }: { home: PublicBlogHome; targets: BlogHeroTargets }) {
  const eyebrow = home.eyebrow.trim();
  const text = home.text.trim();
  const buttons = home.buttons.flatMap((button) => {
    const href = blogHeroHref(button, targets);
    // The shop is the other site, so its button opens a new tab (NAV-03).
    return href
      ? [
          {
            label: button.label.trim(),
            href,
            newTab: button.destination === 'shop',
          },
        ]
      : [];
  });
  return (
    <section className={classes.hero} data-accent={home.background === 'accent' || undefined} aria-labelledby="blog-hero-title">
      <div className={classes.inner}>
        <div className={classes.heroGrid} data-photo={home.imageUrl ? '' : undefined}>
          <div className={classes.heroWords}>
            <Arc size="narrow" icons={home.icons} />
            {eyebrow && <Text className={`${classes.eyebrow} ${classes.eyebrowAccent}`}>{eyebrow}</Text>}
            <Title order={1} id="blog-hero-title" className={`${classes.display} ${classes.heroTitle} ${classes.wrap}`}>
              {home.heading.trim() || DEFAULT_BLOG_HOME_HEADING}
            </Title>
            {text && <Text className={`${classes.lead} ${classes.heroText}`}>{text}</Text>}
            {buttons.length > 0 && (
              <Group gap="sm" mt="xs">
                {buttons.map((button, at) => (
                  <Button key={at} component="a" href={button.href} size="lg" variant={at === 0 ? 'filled' : 'outline'} {...(button.newTab ? NEW_TAB : {})}>
                    {button.label}
                    {button.newTab && <NewTabMark />}
                  </Button>
                ))}
              </Group>
            )}
          </div>
          {home.imageUrl && (
            <div className={classes.heroPhoto}>
              <img src={home.imageUrl} alt="" />
            </div>
          )}
        </div>
        <Arc size="wide" icons={home.icons} />
      </div>
    </section>
  );
}
