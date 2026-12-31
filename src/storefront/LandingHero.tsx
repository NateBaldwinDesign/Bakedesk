/**
 * The landing page's opening (LANDING-01): one photo filling the whole top of the page, with the logo, headline and
 * words over its lower part, then two equal ways in, one for blog readers and one for neighbors. It looks nothing like
 * the shop's hero on purpose, so visitors can tell the two addresses apart. The words keep dark-mode colors in both
 * modes, over a deep accent shade that covers the photo enough to read; without a photo, that shade is the background.
 */
import { Button, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';
import { LANDING_HEADLINE, LANDING_WORDS } from '../logic/landingWords';
import type { StorefrontData } from '../logic/storefrontContracts';
import { schemeVariables } from '../theme/shopTheme';
import classes from './LandingHero.module.css';
import shared from './Storefront.module.css';

export function LandingHero({
  shop,
  theme,
  blog,
  farmstandTo,
  shopTo,
}: {
  shop: StorefrontData['shop'];
  theme: StorefrontData['theme'];
  /** The blog's address; null when there is none. */
  blog: string | null;
  /** Where the farmstand is on the shop; null when it's off or hidden, and the button goes to the shop instead. */
  farmstandTo: string | null;
  shopTo: string;
}) {
  const photo = shop.landingPhotoUrl;
  return (
    <section
      className={classes.hero}
      aria-labelledby="landing-title"
      data-photo={photo ? '' : undefined}
      data-mantine-color-scheme="dark"
      style={schemeVariables(theme, 'dark')}
    >
      {photo && <img src={photoAtWidth(photo, PHOTO_WIDTH.full)} alt="" className={classes.photo} fetchPriority="high" />}
      <div className={classes.shade}>
        <div className={`${shared.inner} ${classes.words}`}>
          {shop.logoUrl && <img src={shop.logoUrl} alt="" className={classes.logo} data-shape={shop.heroLogoShape ?? 'rounded'} />}
          <Title order={1} id="landing-title" className={`${shared.display} ${classes.headline}`}>
            {shop.landingTitle || LANDING_HEADLINE}
          </Title>
          <Text className={`${classes.lead} ${shared.heroText} ${shared.wrap}`}>{shop.landingText || LANDING_WORDS}</Text>
          <div className={classes.doors}>
            {blog !== null && (
              <Button component="a" href={blog} size="lg">
                Read the blog
              </Button>
            )}
            <Button component={Link} to={farmstandTo ?? shopTo} size="lg">
              {farmstandTo === null ? 'Visit the shop' : 'Visit the farmstand'}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
