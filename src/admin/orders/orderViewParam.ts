import { ORDER_VIEWS, type OrderView } from '../../logic/orderContracts';

/** The Orders list shown when the address has no `view`, or one we don't know. */
export const DEFAULT_ORDER_VIEW: OrderView = 'open';

export const ORDER_VIEW_LABELS: Record<OrderView, string> = {
  requests: 'Requests',
  open: 'Open',
  complete: 'Complete',
  all: 'All',
};

/** The Orders heading on wide screens, where the side navigation replaces the segment tabs (D-043). */
export const ORDER_VIEW_TITLES: Record<OrderView, string> = {
  requests: 'Order requests',
  open: 'Open orders',
  complete: 'Complete orders',
  all: 'All orders',
};

/** Reads `?view=` from the Orders address. */
export function readOrderView(params: URLSearchParams): OrderView {
  const view = params.get('view');
  return ORDER_VIEWS.find((known) => known === view) ?? DEFAULT_ORDER_VIEW;
}

export const orderViewPath = (view: OrderView) => `/admin/orders?view=${view}`;
