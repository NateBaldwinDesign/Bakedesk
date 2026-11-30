import { useParams } from 'react-router';
import { isShopId } from '../api/shops';
import { ScreenPlaceholder } from '../components/ScreenPlaceholder';
import { StandalonePage } from '../components/StandalonePage';

/** Customer storefront at `#/s/:shopId`; built in Phase 5. */
export function StorefrontScreen() {
  const { shopId = '' } = useParams();
  return (
    <StandalonePage>
      {isShopId(shopId) ? (
        <ScreenPlaceholder title="Storefront">Online ordering for this shop is coming soon.</ScreenPlaceholder>
      ) : (
        <ScreenPlaceholder title="Shop not found">Check the link the baker sent you.</ScreenPlaceholder>
      )}
    </StandalonePage>
  );
}
