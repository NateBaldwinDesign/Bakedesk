---
name: custom-icon
description: Use when drawing a new custom icon or changing one in src/components/icons/. Covers how Tabler icons are built (grid, margin, stroke, outline and filled), how to draw a matching icon, the build pattern and the checks.
---

# Custom icons that match Tabler

The app's icons come from `@tabler/icons-react` (D-025). When Tabler has no icon for something, we draw our own so it looks and behaves exactly like a Tabler icon (D-148). The first is the hen in `src/components/icons/IconChicken.ts`.

## How a Tabler icon is built (version 3.54)
- **Grid:** `viewBox="0 0 24 24"`, default `size` 24 (sets `width` and `height`).
- **Safe margin:** the drawing stays inside 2 to 22 on both axes. Outline lines usually sit between 3 and 21, so at stroke 2 their outer edge lands on 2 and 22. Most icons fill the full height or width of that area: egg 3 to 21 tall, pig 3 to 21 wide.
- **Outline** (`type "outline"`): `fill="none"`, `stroke="currentColor"`, `stroke-width` from the `stroke` prop (default **2**), `stroke-linecap="round"`, `stroke-linejoin="round"`. No fills.
- **Filled** (`type "filled"`, name ends in `-filled`): `fill="currentColor"`, `stroke="none"`. It is a **separate drawing**, not the outline filled in: the same silhouette traced along the outline's outer edge (about 1 unit bigger all round; `IconEgg` spans 5 to 19 wide, `IconEggFilled` 4 to 20). Inner details become cut-outs or small gaps, never strokes. The `stroke` prop does nothing on filled icons.
- **Props:** `size`, `stroke`, `color` (default `currentColor`), `title`, `className`, plus any svg prop. The svg gets the classes `tabler-icon tabler-icon-NAME`.
- **Paths:** almost every icon uses only `<path>` elements (all but 7 of about 6,580), each with a `key` (`svg-0`, `svg-1`, ...). The first command is an absolute `M`, then lower-case relative commands (`c`, `a`, `l`, `h`, `v`, `z`). Numbers have up to 3 decimals, without leading zeros (`.5`, `-.3`), separated by spaces.
- **Style:** simple shapes, 1 to 4 paths, rounded curves and circular arcs. Animals are drawn whole, in side view (pig, fish, dog). Dots are a zero-length line (`M15 11v.01`). Corners are soft (round joins). There's very little inner detail.

## Drawing a new icon
1. Check Tabler first (`ls node_modules/@tabler/icons-react/dist/esm/icons | grep -i NAME`). Use the Tabler icon if it exists.
2. Read 3 or 4 similar Tabler icons' `__iconNode` in `node_modules/@tabler/icons-react/dist/esm/icons/IconNAME.mjs` to match their size and weight.
3. Sketch the outline on the 24 grid with absolute coordinates first. Rules:
   - Keep 2 to 4 parts. Drop anything that would merge at 16 px.
   - Leave at least **4 units between the centres of nearby lines** (2 units of clear space at stroke 2). Below that, holes close up at 16 px or at stroke 2.5.
   - Keep line centres inside 2 to 22 (aim for 3 to 21) and fill most of the height or width.
   - Face left for side views unless there's a reason not to. Join parts into one outline where you can (the hen's comb, head, tail and body are one path).
4. Draw the filled version: trace the outline's outer edge (offset by 1). Keep notches and gaps that carry meaning (the hen's comb dip, the gap between head and tail).
5. Convert to Tabler style: relative commands and short numbers. Arcs must not be rotated (`a r r 0 large sweep dx dy`).
6. **Preview before wiring it in:** render the icon beside 3 to 5 Tabler icons at 16, 24 and 64 px, at stroke 1, 1.5 and 2, plus the filled version. Show it to the owner. A quick way on a Mac is to write an SVG sheet and run `qlmanage -t -s 1000 -o OUTDIR sheet.svg` (built in, no packages). Keep preview files in the session folder, not the repo.

## Build pattern
One file per icon in `src/components/icons/IconNAME.ts`. Build it with Tabler's own helper so every Tabler setting carries over:

```ts
import { createReactComponent, type IconNode } from '@tabler/icons-react';

export const chickenNode: IconNode = [['path', { d: 'M6.5 9c...z', key: 'svg-0' }]];
export const chickenFilledNode: IconNode = [['path', { d: 'M5.7 9.6c...z', key: 'svg-0' }]];

export const IconChicken = createReactComponent('outline', 'chicken', 'Chicken', chickenNode);
export const IconChickenFilled = createReactComponent('filled', 'chicken-filled', 'ChickenFilled', chickenFilledNode);
```

- Names: `IconName` and `IconNameFilled`. The second argument is kebab-case (`chicken`, `chicken-filled`).
- Use it exactly like a Tabler icon: `<IconChicken size={64} stroke={1.5} />`. Add `aria-hidden` when it sits next to text, and an `aria-label` on the button when the button shows only the icon.
- Colors: always `currentColor` (the default). Never put color values in the path data (`npm run check:colors`).
- Always make both versions, so switching the app between outline and filled covers custom icons too.

## Checks
- Add the icon to `CUSTOM_ICONS` in `src/components/icons/customIcons.test.tsx`. That test checks two things:
  - it renders the same svg settings as a Tabler icon, with and without `size`, `stroke`, `color` and `className`
  - its paths stay inside 2 to 22 (`tests/iconBounds.ts`)
- `iconBounds` reads the path commands Tabler uses (M L H V C A Z, absolute or relative). Extend it if a new icon needs another command.

## Don't
- Hand-draw a copy of an existing Tabler icon, or add another icon package (D-025).
- Use `<circle>`, `<rect>` or transforms. Draw everything with `<path>` like Tabler does, so `iconBounds` can check it.
- Fill or color part of an outline icon.
