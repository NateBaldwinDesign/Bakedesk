import { APP_NAME, SHOP_ID } from '../config';
import { NotSetUp } from '../components/NotSetUp';
import { StandalonePage } from '../components/StandalonePage';
import { Band, Storefront, StorefrontFooter } from './Storefront';
import { isLandingHost } from '../landing';
import { SITE } from '../siteConfig';

/**
 * The customer storefront, the site's home page (plan Section 10.1), the farmstand's own page (SITE-01), a drop's page
 * (SITE-02) or the landing page (SITE-04). The landing page's links stay on this site while it's previewed here.
 */
export function StorefrontScreen({ page = 'home' }: { page?: 'home' | 'farmstand' | 'drop' | 'landing' }) {
  const landingHost = isLandingHost(window.location.hostname, SITE);
  return (
    <StandalonePage wide>
      {SHOP_ID ? (
        <Storefront
          shopId={SHOP_ID}
          fallbackName={APP_NAME}
          page={page}
          shopOrigin={landingHost ? SITE.shopOrigin : ''}
          openDropRedirect={landingHost && SITE.redirectToOpenDrop ? `${SITE.shopOrigin}/` : null}
        />
      ) : (
        <>
          <Band>
            <NotSetUp audience="customer" />
          </Band>
          <StorefrontFooter name={APP_NAME} band />
        </>
      )}
    </StandalonePage>
  );
}
