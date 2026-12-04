import type { IconNode } from '@tabler/icons-react';

type Box = { minX: number; minY: number; maxX: number; maxY: number };

/**
 * The area a custom icon's paths cover on the 24 × 24 grid, measured along the drawn line
 * (stroke centre for outline icons, edge for filled ones). Supports the commands Tabler uses: M L H V C A Z.
 */
export function iconBounds(node: IconNode): Box {
  const box: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const add = (x: number, y: number) => {
    box.minX = Math.min(box.minX, x);
    box.minY = Math.min(box.minY, y);
    box.maxX = Math.max(box.maxX, x);
    box.maxY = Math.max(box.maxY, y);
  };
  for (const [tag, attrs] of node) {
    if (tag !== 'path' || !attrs.d) throw new Error(`iconBounds only reads <path d>, got <${tag}>`);
    walkPath(attrs.d, add);
  }
  return box;
}

const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, a: 7, z: 0 };
const STEPS = 32;

function walkPath(d: string, add: (x: number, y: number) => void) {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  let i = 0;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let command = '';
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) command = tokens[i++];
    const lower = command.toLowerCase();
    const count = ARGS[lower];
    if (count === undefined) throw new Error(`iconBounds does not support "${command}"`);
    const n = tokens.slice(i, i + count).map(Number);
    i += count;
    const rel = command === lower;
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    if (lower === 'z') {
      x = startX;
      y = startY;
      if (i >= tokens.length) break;
      continue;
    }
    if (lower === 'm' || lower === 'l') {
      x = ox + n[0];
      y = oy + n[1];
      if (lower === 'm') {
        startX = x;
        startY = y;
        command = rel ? 'l' : 'L';
      }
    } else if (lower === 'h') x = ox + n[0];
    else if (lower === 'v') y = oy + n[0];
    else if (lower === 'c') {
      const [x1, y1, x2, y2, ex, ey] = [ox + n[0], oy + n[1], ox + n[2], oy + n[3], ox + n[4], oy + n[5]];
      for (let s = 1; s <= STEPS; s++) {
        const t = s / STEPS;
        const u = 1 - t;
        add(u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * ex, u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * ey);
      }
      x = ex;
      y = ey;
    } else {
      const [ex, ey] = [ox + n[5], oy + n[6]];
      sampleArc(x, y, n[0], n[1], n[3] === 1, n[4] === 1, ex, ey, add);
      x = ex;
      y = ey;
    }
    add(x, y);
  }
}

/** Points along an SVG arc (no rotation; Tabler arcs are circles), using the endpoint-to-centre conversion from the SVG spec. */
function sampleArc(x0: number, y0: number, rx: number, ry: number, large: boolean, sweep: boolean, x1: number, y1: number, add: (x: number, y: number) => void) {
  const dx = (x0 - x1) / 2;
  const dy = (y0 - y1) / 2;
  const scale = Math.max(1, Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)));
  rx *= scale;
  ry *= scale;
  const num = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx;
  const den = rx * rx * dy * dy + ry * ry * dx * dx;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cx = (k * rx * dy) / ry + (x0 + x1) / 2;
  const cy = (-k * ry * dx) / rx + (y0 + y1) / 2;
  const start = Math.atan2((y0 - cy) / ry, (x0 - cx) / rx);
  let delta = Math.atan2((y1 - cy) / ry, (x1 - cx) / rx) - start;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  for (let s = 1; s <= STEPS; s++) {
    const angle = start + (delta * s) / STEPS;
    add(cx + rx * Math.cos(angle), cy + ry * Math.sin(angle));
  }
}
