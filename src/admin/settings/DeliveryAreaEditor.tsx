/**
 * Draws the delivery area (DELIVERY-01): start with a circle, then drag its corners on the map or use the buttons.
 * Everything the map can do by dragging has a button here, so it works with a keyboard or screen reader too.
 */
import { Component, Suspense, lazy, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Group, NumberInput, SegmentedControl, Skeleton, Stack, Text, TextInput, Title } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { areaResult } from '../../logic/addressLookup';
import { AREA_LIMITS, circleShape, type DeliveryArea, type MapPoint } from '../../logic/deliveryArea';
import { DELIVERY_LIMITS } from '../../logic/delivery';
import { deliveryFindAddressDataSchema } from '../../logic/deliveryContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { adminCall } from '../auth/authApi';
import { addCorner, changeShape, movePoint, moveShape, removeCorner, removeShape, scaleShape, shapeAt, shapeName, type Direction, type ShapeKind, type ShapeRef } from './areaEdit';

const AreaMap = lazy(() => import('./AreaMap'));

const PATCH_MILES = 0.5;
const MOVES: Direction[] = ['north', 'south', 'west', 'east'];
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

/** The map file or its pictures failing never stops the rest of the settings from working. */
class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <Alert color={STATUS_COLOR.warning} title="Couldn’t load the map">
        Your saved area still works. Reload the page to try the map again.
      </Alert>
    ) : (
      this.props.children
    );
  }
}

const TEST_RESULT = {
  inside: 'Inside your delivery area. Customers here can choose Delivery.',
  outside: 'Outside your delivery area. Customers here can only choose Pickup.',
  notFound: 'We couldn’t find that address. Check the street number, city, state and ZIP.',
  unavailable: 'The address lookup isn’t answering right now. Try again in a few minutes.',
} as const;

interface Props {
  shopId: string;
  area: DeliveryArea;
  onChange: (area: DeliveryArea) => void;
  pickupAddress: string;
}

export function DeliveryAreaEditor({ shopId, area, onChange, pickupAddress }: Props) {
  const online = useOnline();
  const [chosen, setChosen] = useState<ShapeRef | null>(area.areas.length > 0 ? { kind: 'areas', index: 0 } : null);
  const [corner, setCorner] = useState<number | null>(null);
  const [center, setCenter] = useState<MapPoint | null>(null);
  const [fit, setFit] = useState(0);
  const [miles, setMiles] = useState<number | string>(5);
  const [step, setStep] = useState<number | string>(0.25);
  const [address, setAddress] = useState('');

  const find = async (text: string) => (await adminCall(shopId, 'delivery.findAddress', { schema: deliveryFindAddressDataSchema, payload: { address: text } })).data.points;

  const add = (kind: ShapeKind, shape: MapPoint[]) => {
    onChange({ ...area, [kind]: [...area[kind], shape] });
    setChosen({ kind, index: area[kind].length });
    setCorner(null);
    if (kind === 'areas') setFit((count) => count + 1);
  };

  const size = typeof miles === 'number' && miles > 0 ? Math.min(miles, AREA_LIMITS.miles) : null;
  const circle = useMutation({
    mutationFn: () => find(pickupAddress.trim()),
    onSuccess: (points) => {
      const home = points?.[0];
      if (home && size) add('areas', circleShape(home, size));
    },
  });
  const test = useMutation({ mutationFn: () => find(address.trim()) });
  const testedPoint = test.data?.[0] ?? null;
  // Worked out here, against the area on screen, so an area can be tested before it's saved.
  const testResult = test.data === undefined ? null : areaResult(test.data, area);

  const shape = shapeAt(area, chosen);
  const by = typeof step === 'number' && step > 0 ? step : 0;
  const change = (next: MapPoint[]) => chosen && onChange(changeShape(area, chosen, next));
  const move = (direction: Direction) =>
    shape && change(corner === null ? moveShape(shape, direction, by) : shape.map((point, i) => (i === corner ? movePoint(point, direction, by) : point)));
  const refs: ShapeRef[] = (['areas', 'holes'] as const).flatMap((kind) => area[kind].map((_, index) => ({ kind, index })));

  return (
    <Stack gap="lg">
      <Stack gap={4}>
        <Title order={2} size="h4">
          Delivery area
        </Title>
        <Text size="sm" c="dimmed">
          Only you see this map. Customers just learn whether you deliver to their address. Map positions are approximate, so draw a
          little past the last house you’d serve.
        </Text>
      </Stack>

      <Stack gap="sm">
        <NumberInput
          label="Circle size (miles)"
          description="From the middle of the circle to its edge. You can change the shape after."
          min={0.25}
          max={AREA_LIMITS.miles}
          step={1}
          value={miles}
          onChange={setMiles}
          maw={280}
        />
        <Group gap="sm">
          <Button
            variant="default"
            loading={circle.isPending}
            disabled={!online || size === null || pickupAddress.trim().length < 5 || area.areas.length >= AREA_LIMITS.shapes}
            onClick={() => circle.mutate()}
          >
            Draw a circle around my pickup address
          </Button>
          <Button
            variant="default"
            disabled={center === null || size === null || area.areas.length >= AREA_LIMITS.shapes}
            onClick={() => center && size && add('areas', circleShape(center, size))}
          >
            Draw a circle in the middle of the map
          </Button>
        </Group>
        {pickupAddress.trim().length < 5 && (
          <Text size="sm" c="dimmed">
            Add your pickup address above to draw a circle around it.
          </Text>
        )}
        {circle.isSuccess && !circle.data?.[0] && (
          <Text size="sm" role="status">
            {circle.data === null ? TEST_RESULT.unavailable : 'We couldn’t find your pickup address.'} You can move the map to your town and draw
            the circle in the middle of it.
          </Text>
        )}
        {circle.isError && (
          <Text size="sm" role="alert">
            {errorText(circle.error)}
          </Text>
        )}
      </Stack>

      <MapBoundary>
        <Suspense fallback={<Skeleton height={384} />}>
          <AreaMap
            area={area}
            chosen={chosen}
            corner={corner}
            tested={testedPoint}
            fit={fit}
            onChange={onChange}
            onChoose={(ref) => {
              setChosen(ref);
              setCorner(null);
            }}
            onCorner={setCorner}
            onMove={setCenter}
          />
        </Suspense>
      </MapBoundary>

      {area.areas.length > 0 && (
        <Stack gap={4} align="flex-start">
          <Button
            variant="default"
            size="compact-sm"
            disabled={center === null || area.holes.length >= AREA_LIMITS.shapes}
            onClick={() => center && add('holes', circleShape(center, PATCH_MILES, 8))}
          >
            Add “No delivery here”
          </Button>
          <Text size="sm" c="dimmed">
            Adds a patch in the middle of the map for a spot you can’t reach, inside your delivery area.
          </Text>
        </Stack>
      )}

      {refs.length > 0 && (
        <Stack gap="sm">
          <SegmentedControl
            aria-label="Shape to change"
            orientation={refs.length > 2 ? 'vertical' : 'horizontal'}
            data={refs.map((ref) => ({ value: `${ref.kind}-${ref.index}`, label: shapeName(area, ref) }))}
            value={chosen ? `${chosen.kind}-${chosen.index}` : ''}
            onChange={(value) => {
              setChosen(refs.find((ref) => `${ref.kind}-${ref.index}` === value) ?? null);
              setCorner(null);
            }}
          />
          {chosen && shape && (
            <Card padding="md">
              <Stack gap="md">
                <Text size="sm" role="status">
                  {corner === null
                    ? 'The whole shape is chosen. Drag a corner on the map, or use these buttons.'
                    : `Corner ${corner + 1} of ${shape.length} is chosen. Drag it on the map, or use these buttons.`}
                </Text>
                <Group gap="xs">
                  <Button variant="default" size="compact-sm" onClick={() => setCorner(corner === null ? shape.length - 1 : (corner - 1 + shape.length) % shape.length)}>
                    Previous corner
                  </Button>
                  <Button variant="default" size="compact-sm" onClick={() => setCorner(corner === null ? 0 : (corner + 1) % shape.length)}>
                    Next corner
                  </Button>
                  {corner !== null && (
                    <Button variant="default" size="compact-sm" onClick={() => setCorner(null)}>
                      Whole shape
                    </Button>
                  )}
                </Group>
                <NumberInput label="Move by (miles)" min={0.01} max={AREA_LIMITS.miles} step={0.25} value={step} onChange={setStep} maw={280} />
                <Group gap="xs">
                  {MOVES.map((direction) => (
                    <Button key={direction} variant="default" size="compact-sm" disabled={by === 0} onClick={() => move(direction)}>
                      {`Move ${direction}`}
                    </Button>
                  ))}
                </Group>
                {corner === null ? (
                  <Group gap="xs">
                    <Button variant="default" size="compact-sm" onClick={() => change(scaleShape(shape, 1.1))}>
                      Bigger
                    </Button>
                    <Button variant="default" size="compact-sm" onClick={() => change(scaleShape(shape, 1 / 1.1))}>
                      Smaller
                    </Button>
                    <Button
                      variant="subtle"
                      size="compact-sm"
                      color={STATUS_COLOR.error}
                      onClick={() => {
                        onChange(removeShape(area, chosen));
                        setChosen(null);
                      }}
                    >
                      {`Remove ${shapeName(area, chosen)}`}
                    </Button>
                  </Group>
                ) : (
                  <Group gap="xs">
                    <Button
                      variant="default"
                      size="compact-sm"
                      disabled={shape.length >= AREA_LIMITS.points}
                      onClick={() => {
                        change(addCorner(shape, corner));
                        setCorner(corner + 1);
                      }}
                    >
                      Add a corner after this one
                    </Button>
                    <Button
                      variant="subtle"
                      size="compact-sm"
                      color={STATUS_COLOR.error}
                      disabled={shape.length <= 3}
                      onClick={() => {
                        change(removeCorner(shape, corner));
                        setCorner(null);
                      }}
                    >
                      Remove this corner
                    </Button>
                  </Group>
                )}
              </Stack>
            </Card>
          )}
        </Stack>
      )}

      {area.areas.length > 0 && (
        <Stack gap="sm">
          <TextInput
            label="Test an address"
            description="Street, city, state and ZIP. Checks the area on the map, even before you save it. We only send this address to the US Census Bureau’s address lookup, and it isn’t saved."
            maxLength={DELIVERY_LIMITS.address}
            autoComplete="off"
            value={address}
            onChange={(event) => {
              setAddress(event.currentTarget.value);
              test.reset();
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              if (online && address.trim().length >= 5) test.mutate();
            }}
          />
          <Group>
            <Button variant="default" loading={test.isPending} disabled={!online || address.trim().length < 5} onClick={() => test.mutate()}>
              Test address
            </Button>
          </Group>
          {testResult && (
            <Text size="sm" fw={600} role="status">
              {TEST_RESULT[testResult]}
            </Text>
          )}
          {test.isError && (
            <Text size="sm" role="alert">
              {errorText(test.error)}
            </Text>
          )}
        </Stack>
      )}
      {!online && <Text size="sm">You’re offline. Connect to the internet to look up addresses and load the map.</Text>}
    </Stack>
  );
}
