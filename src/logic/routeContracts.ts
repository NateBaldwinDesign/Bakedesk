/** `route.get` (CAL-02): one day's delivery stops in driving order, with Google Maps links. */
import { z } from 'zod';

export const routeGetPayload = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.'),
});

export const routeStopSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  customerName: z.string(),
  dueTime: z.string().nullable(),
  address: z.string(),
  /** The order has a good that must be handed to someone in person (DELIVERY-01). */
  handOver: z.boolean().optional(),
});
export type RouteStop = z.infer<typeof routeStopSchema>;

export const routeDataSchema = z.object({
  date: z.string(),
  /** Where the route starts and ends: the pickup address, or '' when none is set. */
  home: z.string(),
  stops: z.array(routeStopSchema),
  /** Google Maps directions; more than one when the route is split into parts. */
  links: z.array(z.string()),
  /** True when Google put the stops in driving order; false means time order. */
  sorted: z.boolean(),
});
export type RouteData = z.infer<typeof routeDataSchema>;
