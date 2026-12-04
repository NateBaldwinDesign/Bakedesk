import { createReactComponent, type IconNode } from '@tabler/icons-react';

/** A hen in side view, facing left: comb, beak, tail and one leg (custom icon, ICON-01, D-148). */
export const chickenNode: IconNode = [
  [
    'path',
    {
      d: 'M6.5 9c-2 3.5 -.5 9 5.5 9c5.5 0 9 -3.5 8.5 -8.5c-.3 -3 -1.5 -5.5 -3 -5.5c-1.5 0 -1.7 2.5 -2 4.5c-.3 2.5 -4 2.5 -4.2 0c-.2 -1.2 .8 -1.9 0 -3.2a1.3 1.3 0 0 0 -2.3 -1a1.3 1.3 0 0 0 -2.2 .9l-.4 1.4l-2.6 1.2z',
      key: 'svg-0',
    },
  ],
  ['path', { d: 'M12 18v3', key: 'svg-1' }],
  ['path', { d: 'M10 21h3', key: 'svg-2' }],
];

/** The same hen as solid shapes: the outer edge of the outline at stroke 2. */
export const chickenFilledNode: IconNode = [
  [
    'path',
    {
      d: 'M5.7 9.6c-2.3 3.3 -.5 9.4 6.3 9.4c6.2 0 10 -3.8 9.5 -9.6c-.3 -3.4 -1.7 -6.4 -4 -6.4c-2.3 0 -2.7 3 -3 5.4c-.2 1.5 -2.1 1.5 -2.2 0c-.2 -1.2 .8 -2 0 -3.5a1.8 1.8 0 0 0 -3.2 -1.5a1.85 1.85 0 0 0 -3.3 1.6l-.3 1.1l-2.1 .8a1 1 0 0 0 0 1.8z',
      key: 'svg-0',
    },
  ],
  ['path', { d: 'M13 18.5v1.5a1 1 0 0 1 0 2h-3a1 1 0 0 1 0 -2h1v-1.5z', key: 'svg-1' }],
];

export const IconChicken = createReactComponent('outline', 'chicken', 'Chicken', chickenNode);
export const IconChickenFilled = createReactComponent('filled', 'chicken-filled', 'ChickenFilled', chickenFilledNode);
