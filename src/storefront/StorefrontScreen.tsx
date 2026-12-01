import { APP_NAME, SHOP_ID } from '../config';
import { NotSetUp } from '../components/NotSetUp';
import { StandalonePage } from '../components/StandalonePage';
import { Storefront, StorefrontFooter } from './Storefront';

/** The customer storefront, the site's home page (plan Section 10.1). */
export function StorefrontScreen() {
  return (
    <StandalonePage>
      {SHOP_ID ? (
        <Storefront shopId={SHOP_ID} fallbackName={APP_NAME} />
      ) : (
        <>
          <NotSetUp audience="customer" />
          <StorefrontFooter name={APP_NAME} />
        </>
      )}
    </StandalonePage>
  );
}
