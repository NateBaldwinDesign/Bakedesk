import { APP_NAME, SHOP_ID } from '../config';
import { NotSetUp } from '../components/NotSetUp';
import { StandalonePage } from '../components/StandalonePage';
import { Band, Storefront, StorefrontFooter } from './Storefront';

/** The customer storefront, the site's home page (plan Section 10.1), the farmstand's own page (SITE-01) or a drop's page (SITE-02). */
export function StorefrontScreen({ page = 'home' }: { page?: 'home' | 'farmstand' | 'drop' }) {
  return (
    <StandalonePage wide>
      {SHOP_ID ? (
        <Storefront shopId={SHOP_ID} fallbackName={APP_NAME} page={page} />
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
