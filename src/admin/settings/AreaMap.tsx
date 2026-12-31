/**
 * The map in Pickup and delivery (DELIVERY-01), loaded only when that screen opens. OpenStreetMap draws the streets;
 * the area itself never leaves this page until it's saved. Every change here also has a button in DeliveryAreaEditor.
 */
import { useEffect, useRef } from 'react';
import { DomEvent, LayerGroup, Map as LeafletMap, Marker, Polygon, SVG, TileLayer, divIcon, latLngBounds } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { DeliveryArea, MapPoint } from '../../logic/deliveryArea';
import { changeShape, shapeAt, type ShapeKind, type ShapeRef } from './areaEdit';
import classes from './AreaMap.module.css';

const USA: MapPoint = { lat: 39.5, lng: -98.35 };
const USA_ZOOM = 4;
const STREET_ZOOM = 13;
const TOUCH = 44;

export interface AreaMapProps {
  area: DeliveryArea;
  chosen: ShapeRef | null;
  corner: number | null;
  /** The last address tested, marked on the map. */
  tested: MapPoint | null;
  /** Changes when the map should fit around the whole area again. */
  fit: number;
  onChange: (area: DeliveryArea) => void;
  onChoose: (ref: ShapeRef) => void;
  onCorner: (index: number) => void;
  onMove: (center: MapPoint) => void;
}

const same = (a: ShapeRef | null, kind: ShapeKind, index: number) => a?.kind === kind && a.index === index;
const cornerIcon = (look: string) => divIcon({ className: [classes.corner, look].filter(Boolean).join(' '), iconSize: [TOUCH, TOUCH] });

export default function AreaMap(props: AreaMapProps) {
  const { area, chosen, corner, tested, fit } = props;
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    if (!box.current) return;
    const made = new LeafletMap(box.current, { center: [USA.lat, USA.lng], zoom: USA_ZOOM, renderer: new SVG(), scrollWheelZoom: false });
    made.attributionControl.setPrefix(false);
    new TileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: classes.tiles ?? '',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    }).addTo(made);
    layer.current = new LayerGroup().addTo(made);
    made.on('moveend', () => {
      const { lat, lng } = made.getCenter();
      latest.current.onMove({ lat, lng });
    });
    map.current = made;
    return () => {
      map.current = null;
      made.remove();
    };
  }, []);

  useEffect(() => {
    const shapes = latest.current.area.areas;
    if (map.current && shapes.length > 0) {
      map.current.fitBounds(latLngBounds(shapes.flat().map(({ lat, lng }) => [lat, lng])), { padding: [24, 24], animate: false });
    }
  }, [fit]);

  useEffect(() => {
    if (map.current && tested) map.current.setView([tested.lat, tested.lng], Math.max(map.current.getZoom(), STREET_ZOOM), { animate: false });
  }, [tested]);

  useEffect(() => {
    const group = layer.current;
    if (!group) return;
    group.clearLayers();
    const draw = (kind: ShapeKind, look: string | undefined) =>
      area[kind].forEach((shape, index) => {
        const isChosen = same(chosen, kind, index);
        new Polygon(
          shape.map(({ lat, lng }) => [lat, lng]),
          { className: [look, isChosen && classes.chosen].filter(Boolean).join(' ') },
        )
          .on('click', () => latest.current.onChoose({ kind, index }))
          .addTo(group);
      });
    draw('areas', classes.area);
    draw('holes', classes.hole);

    shapeAt(area, chosen)?.forEach(({ lat, lng }, index) => {
      new Marker([lat, lng], { draggable: true, keyboard: false, icon: cornerIcon(index === corner ? (classes.cornerChosen ?? '') : '') })
        .on('click', (event) => {
          DomEvent.stopPropagation(event);
          latest.current.onCorner(index);
        })
        .on('dragend', (event) => {
          const { area: now, chosen: ref } = latest.current;
          const shape = shapeAt(now, ref);
          if (!ref || !shape) return;
          const to = (event.target as Marker).getLatLng();
          latest.current.onCorner(index);
          latest.current.onChange(changeShape(now, ref, shape.map((point, i) => (i === index ? { lat: to.lat, lng: to.lng } : point))));
        })
        .addTo(group);
    });
    if (tested) new Marker([tested.lat, tested.lng], { interactive: false, keyboard: false, icon: cornerIcon(classes.tested ?? '') }).addTo(group);
  }, [area, chosen, corner, tested]);

  return <div ref={box} className={classes.map} role="application" aria-label="Map of your delivery area" />;
}
