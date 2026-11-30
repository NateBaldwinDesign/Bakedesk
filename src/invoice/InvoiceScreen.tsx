import { ScreenPlaceholder } from '../components/ScreenPlaceholder';
import { StandalonePage } from '../components/StandalonePage';

/** Customer invoice at `#/i/:shopId/:token`; built in Phase 5. */
export function InvoiceScreen() {
  return (
    <StandalonePage>
      <ScreenPlaceholder title="Invoice">Invoices are coming soon.</ScreenPlaceholder>
    </StandalonePage>
  );
}
