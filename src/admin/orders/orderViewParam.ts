import { ORDER_VIEWS, type OrderView } from '../../logic/orderContracts';

/** The Orders list shown when the address has no `view`, or one we don't know. */
export const DEFAULT_ORDER_VIEW: OrderView = 'open';

export const ORDER_VIEW_LABELS: Record<OrderView, string> = {
  requests: 'Requests',
  open: 'Open',
  complete: 'Complete',
  all: 'All',
};

/** Reads `?view=` from the Orders address. */
export function readOrderView(params: URLSearchParams): OrderView {
  const view = params.get('view');
  return ORDER_VIEWS.find((known) => known === view) ?? DEFAULT_ORDER_VIEW;
}

/** Adding an order inside a drop picks that drop for it (NAV-DROPS-01). */
export const newOrderPath = (dropId: string | null) => (dropId ? `/admin/orders/new?drop=${encodeURIComponent(dropId)}` : '/admin/orders/new');
