/** A day's delivery route (CAL-02): stops in driving order and Google Maps directions, loaded when the baker asks. */
import { useState } from 'react';
import { IconRoute } from '@tabler/icons-react';
import { Alert, Button, List, Skeleton, Stack, Text, Title } from '@mantine/core';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { clockTime } from '../../components/dates/formatDate';
import { HAND_OVER_REMINDER } from '../../logic/delivery';
import type { RouteData } from '../../logic/routeContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useRoute } from './scheduleApi';

const errorText = (error: unknown) =>
  error instanceof ApiError && error.code === 'NOT_FOUND'
    ? 'Your shop script needs updating to plan routes. See “Updating the shop script” in the setup guide.'
    : error instanceof ApiError
      ? error.message
      : friendlyError(error);

/** Plain words about how the route was put together. */
export function routeNote(route: RouteData): string | null {
  if (route.stops.length === 0) return 'No confirmed deliveries this day.';
  if (!route.home) return 'Add a pickup address in Settings, Ordering rules so routes start and end at your kitchen. Stops are in time order.';
  if (route.stops.length > 1 && !route.sorted) return 'Couldn’t work out the shortest route, so stops are in time order.';
  return null;
}

export function DeliveryRoute({ shopId, date }: { shopId: string; date: string }) {
  const online = useOnline();
  const [asked, setAsked] = useState(false);
  const route = useRoute(shopId, date, asked);

  return (
    <Stack gap="xs">
      <Title order={3} size="h4">
        Delivery route
      </Title>
      {!asked ? (
        <Button variant="default" leftSection={<IconRoute size={18} aria-hidden />} onClick={() => setAsked(true)} disabled={!online}>
          Plan delivery route
        </Button>
      ) : route.isPending ? (
        <Skeleton height={72} aria-label="Planning the delivery route" />
      ) : route.isError ? (
        <Alert color={STATUS_COLOR.error} title="Couldn’t plan the route">
          {errorText(route.error)}
        </Alert>
      ) : (
        <RouteStops route={route.data} />
      )}
    </Stack>
  );
}

function RouteStops({ route }: { route: RouteData }) {
  const note = routeNote(route);
  return (
    <Stack gap="xs">
      {note && <Text size="sm">{note}</Text>}
      {route.stops.length > 0 && (
        <List type="ordered" spacing="xs" aria-label="Stops in order">
          {route.stops.map((stop) => (
            <List.Item key={stop.orderId}>
              <Text size="sm" fw={600} style={{ overflowWrap: 'anywhere' }}>
                {stop.customerName}
                {stop.dueTime ? `, ${clockTime(stop.dueTime)}` : ''}
              </Text>
              <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                {stop.address || 'No address on this order'}
              </Text>
              {stop.handOver && <Text size="sm">{HAND_OVER_REMINDER}</Text>}
            </List.Item>
          ))}
        </List>
      )}
      {route.links.map((link, index) => (
        <Button key={link} component="a" href={link} target="_blank" rel="noopener noreferrer">
          {route.links.length > 1 ? `Open directions, part ${index + 1} of ${route.links.length}` : 'Open directions'}
        </Button>
      ))}
    </Stack>
  );
}
