import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { IconEgg, IconEggFilled, type IconNode, type IconProps, type TablerIcon } from '@tabler/icons-react';
import { IconChicken, IconChickenFilled, chickenFilledNode, chickenNode } from './IconChicken';
import { iconBounds } from '../../../tests/iconBounds';

/** Every custom icon, with the Tabler icon of the same kind it must behave like. Add new custom icons here. */
const CUSTOM_ICONS: { name: string; Icon: TablerIcon; node: IconNode; filled: boolean }[] = [
  { name: 'chicken', Icon: IconChicken, node: chickenNode, filled: false },
  { name: 'chicken-filled', Icon: IconChickenFilled, node: chickenFilledNode, filled: true },
];

const svgOf = (Icon: TablerIcon, props: IconProps = {}) => {
  const { container } = render(<Icon {...props} />);
  const svg = container.querySelector('svg');
  if (!svg) throw new Error('no svg');
  return svg;
};

const attributesWithoutClass = (svg: SVGSVGElement) =>
  Object.fromEntries([...svg.attributes].filter((attribute) => attribute.name !== 'class').map((attribute) => [attribute.name, attribute.value]));

describe.each(CUSTOM_ICONS)('custom icon $name', ({ name, Icon, node, filled }) => {
  const Tabler = filled ? IconEggFilled : IconEgg;

  it('has the same svg settings as a Tabler icon, with and without changes', () => {
    const changed: IconProps[] = [{}, { size: 64, stroke: 1.5, color: 'currentColor', className: 'x' }];
    for (const props of changed) {
      expect(attributesWithoutClass(svgOf(Icon, props))).toEqual(attributesWithoutClass(svgOf(Tabler, props)));
    }
    expect(svgOf(Icon).getAttribute('class')).toBe(`tabler-icon tabler-icon-${name}`);
  });

  it('stays inside the 2 px safe margin of the 24 × 24 grid', () => {
    const box = iconBounds(node);
    expect(box.minX).toBeGreaterThanOrEqual(2);
    expect(box.minY).toBeGreaterThanOrEqual(2);
    expect(box.maxX).toBeLessThanOrEqual(22);
    expect(box.maxY).toBeLessThanOrEqual(22);
  });
});

describe('iconBounds', () => {
  it('measures lines, curves and arcs on the grid', () => {
    expect(iconBounds([['path', { d: 'M4 4h16v8' }]])).toEqual({ minX: 4, minY: 4, maxX: 20, maxY: 12 });
    const circle = iconBounds([['path', { d: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0 -16z' }]]);
    expect(circle.minX).toBeCloseTo(4, 1);
    expect(circle.maxX).toBeCloseTo(20, 1);
    expect(iconBounds([['path', { d: 'M2 12c0 -8 20 -8 20 0' }]]).minY).toBeCloseTo(6, 1);
  });
});
