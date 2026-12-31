import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { circleShape } from '../../logic/deliveryArea';
import AreaMap, { type AreaMapProps } from './AreaMap';

const home = { lat: 34.54, lng: -112.47 };
const area = { areas: [circleShape(home, 5, 8)], holes: [circleShape(home, 1, 4)] };

const show = (props: Partial<AreaMapProps> = {}) => {
  const calls = { onChange: vi.fn(), onChoose: vi.fn(), onCorner: vi.fn(), onMove: vi.fn() };
  renderWithProviders(<AreaMap area={area} chosen={{ kind: 'areas', index: 0 }} corner={2} tested={null} fit={0} {...calls} {...props} />);
  return { ...calls, map: screen.getByRole('application', { name: 'Map of your delivery area' }) };
};

describe('AreaMap (DELIVERY-01)', () => {
  it('draws each shape, the chosen shape’s corners and the OpenStreetMap credit', () => {
    const { map, onChoose, onCorner } = show();
    expect(map.querySelectorAll('path')).toHaveLength(2);
    expect(map.querySelectorAll('.leaflet-marker-draggable, .leaflet-marker-icon')).toHaveLength(8);
    expect(screen.getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
    fireEvent.click(map.querySelectorAll('.leaflet-marker-icon')[3] as Element);
    expect(onCorner).toHaveBeenCalledWith(3);
    fireEvent.click(map.querySelectorAll('path')[1] as Element);
    expect(onChoose).toHaveBeenCalledWith({ kind: 'holes', index: 0 });
  });

  it('marks a tested address and moves there', () => {
    const { map, onMove } = show({ chosen: null, corner: null, tested: { lat: 34.6, lng: -112.3 } });
    expect(map.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1);
    const center = onMove.mock.lastCall?.[0] as { lat: number; lng: number };
    expect(center.lat).toBeCloseTo(34.6, 2);
    expect(center.lng).toBeCloseTo(-112.3, 2);
  });
});
