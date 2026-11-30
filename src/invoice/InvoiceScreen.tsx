import { ScreenPlaceholder } from '../components/ScreenPlaceholder';
import { StandalonePage } from '../components/StandalonePage';

/** Customer invoice at `#/i/:token`; built in Phase 5. */
export function InvoiceScreen() {
  return (
    <StandalonePage>
      <ScreenPlaceholder title="Invoice" order={1}>Invoices are coming soon.</ScreenPlaceholder>
    </StandalonePage>
  );
}
