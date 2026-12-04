/**
 * The static part of the Mantine theme: sizes, type and component defaults (plan Section 14.2).
 * No color values here; colors come from the shop theme (src/theme/shopTheme.ts).
 */
// Type-only imports: `Component.extend()` would pull every themed component into the first-load bundle.
import { createTheme, defaultLoaders, getFontSize, getSize, type MantineSize, type MantineThemeComponent } from '@mantine/core';
import { BakeryMiniLoader } from '../components/BakeryMiniLoader';
import classes from './components.module.css';
import controls from './parts/controls.module.css';
import surfaces from './parts/surfaces.module.css';

/** Apple's minimum tap target. */
export const TOUCH_TARGET = '2.75rem';
/** iOS zooms into inputs with text smaller than 16 px. */
export const MIN_INPUT_FONT = '1rem';

const SYSTEM_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const EMOJI = "'Apple Color Emoji', 'Segoe UI Emoji'";

/** Source Sans 3 for body text: clean and modern, its x-height close to Caladea's so the two sit well together (D-071). */
export const BODY_FONT = `'Source Sans 3 Variable', ${SYSTEM_SANS}, ${EMOJI}`;

/** Caladea for headings, always bold (D-071). Cambria is the font it was drawn to match. */
export const HEADING_FONT = 'Caladea, Cambria, Georgia, serif';

/** A radius large enough to round any control into a pill. */
export const PILL = '62.5rem';

/** Soft shadows from one color that design.css picks per color scheme. */
const shadow = (...layers: [string, number][]) =>
  layers.map(([geometry, percent]) => `${geometry} color-mix(in srgb, var(--bd-shadow-color) ${percent}%, transparent)`).join(', ');

/** A Mantine size variable, never smaller than the 44 px tap target. */
const touch = (prefix: string, size: SizeProp) => `max(${TOUCH_TARGET}, ${getSize(size ?? 'md', prefix)})`;

/** Low-importance buttons (`xs` and `compact-*`) look small; controls.module.css keeps their tap area at 44 px. */
const isSmallButton = (size: SizeProp) => size === 'xs' || (typeof size === 'string' && size.startsWith('compact'));

type SizeProp = MantineSize | (string & {}) | number | undefined;
/** A `vars` resolver that only needs the component's `size` prop. */
const sized = (resolve: (size: SizeProp) => Record<string, Record<string, string>>): MantineThemeComponent['vars'] =>
  (_theme: unknown, props: { size?: SizeProp }) => resolve(props.size);

export const mantineTheme = createTheme({
  scale: 1,
  fontFamily: BODY_FONT,
  // Source Sans 3 runs a little small, so body text is 17 px (inputs never go below 16 px).
  fontSizes: { xs: '0.8125rem', sm: '0.9375rem', md: '1.0625rem', lg: '1.1875rem', xl: '1.375rem' },
  lineHeights: { xs: '1.4', sm: '1.45', md: '1.5', lg: '1.5', xl: '1.4' },
  // A 4 px grid, tighter than Mantine's default so screens feel composed rather than loose.
  // `section` is the gap between major sections (D-109): 32 px on phones, 48 px from tablet width up.
  spacing: { xs: '0.25rem', sm: '0.5rem', md: '0.75rem', lg: '1rem', xl: '1.5rem', section: 'clamp(2rem, 1rem + 4vw, 3rem)' },
  shadows: {
    xs: shadow(['0 1px 2px', 6]),
    sm: shadow(['0 1px 2px', 5], ['0 2px 8px', 6]),
    md: shadow(['0 2px 6px', 6], ['0 8px 24px', 9]),
    lg: shadow(['0 4px 12px', 7], ['0 16px 40px', 11]),
    xl: shadow(['0 8px 20px', 8], ['0 24px 60px', 14]),
  },
  headings: {
    fontFamily: HEADING_FONT,
    fontWeight: '700',
    textWrap: 'balance',
    sizes: {
      h1: { fontSize: '2rem', lineHeight: '1.15' },
      h2: { fontSize: '1.75rem', lineHeight: '1.2' },
      h3: { fontSize: '1.25rem', lineHeight: '1.3' },
      h4: { fontSize: '1.0625rem', lineHeight: '1.35' },
      h5: { fontSize: '1rem', lineHeight: '1.4' },
      h6: { fontSize: '0.875rem', lineHeight: '1.4' },
    },
  },
  // Corners grow with the size of the thing: controls 10 px, cards 14 px, sheets 20 px.
  radius: { xs: '0.25rem', sm: '0.5rem', md: '0.625rem', lg: '0.875rem', xl: '1.25rem' },
  defaultRadius: 'md',
  cursorType: 'pointer',
  respectReducedMotion: true,
  focusRing: 'auto',
  primaryColor: 'accent',
  autoContrast: false,
  components: {
    // Every loader (buttons, icon buttons, overlays) swaps bakery icons instead of spinning.
    Loader: { defaultProps: { type: 'bakery', loaders: { ...defaultLoaders, bakery: BakeryMiniLoader } } },
    // `variant: 'filled'` sends the default look through the shop's variantColorResolver,
    // so text on the accent uses Chromagentic's on-accent color instead of Mantine's fixed white.
    Button: {
      defaultProps: { variant: 'filled', radius: PILL },
      classNames: { root: controls.button },
      vars: sized((size) => ({
        root: {
          '--button-height': (isSmallButton(size) && getSize(size, 'button-height')) || touch('button-height', size),
        },
      })),
    },
    ActionIcon: {
      defaultProps: { variant: 'filled', radius: PILL },
      classNames: { root: controls.actionIcon },
      vars: sized((size) => ({ root: { '--ai-size': touch('ai-size', size) } })),
    },
    Chip: {
      defaultProps: { variant: 'filled', radius: PILL },
      vars: sized((size) => ({ root: { '--chip-size': touch('chip-size', size) } })),
    },
    // Soft tinted badges in sentence case read as labels, not Material chips.
    Badge: { defaultProps: { variant: 'light', radius: PILL }, classNames: { root: classes.badge } },
    ThemeIcon: { defaultProps: { variant: 'filled' } },
    Combobox: { classNames: { option: classes.option } },
    Select: { classNames: { option: classes.option } },
    MultiSelect: { classNames: { option: classes.option } },
    Autocomplete: { classNames: { option: classes.option } },
    TagsInput: { classNames: { option: classes.option } },
    Stepper: { vars: () => ({ root: { '--stepper-icon-color': 'var(--bd-color-text-on-accent)' } }) },
    // Help text sits under the field, not between label and field, so fields in a row line up whether or not they have help (D-095).
    InputWrapper: { defaultProps: { inputWrapperOrder: ['label', 'input', 'description', 'error'] } },
    // Every text-style input (TextInput, Textarea, NumberInput, Select, DatePickerInput and so on) is built on Input.
    Input: {
      vars: sized((size) => ({
        wrapper: {
          '--input-height': touch('input-height', size),
          '--input-fz': `max(${MIN_INPUT_FONT}, ${getFontSize(size ?? 'md')})`,
        },
      })),
    },
    SegmentedControl: {
      defaultProps: { radius: PILL },
      // An outlined, bolder selected segment on a lighter track: Mantine's own selection was nearly invisible in light mode.
      classNames: {
        root: classes.segmentRoot,
        label: `${classes.touchControl} ${classes.segmentLabel}`,
        indicator: classes.segmentIndicator,
      },
    },
    Tabs: { classNames: { tab: classes.touchControl } },
    Checkbox: {
      defaultProps: { iconColor: 'var(--bd-color-text-on-accent)' },
      classNames: { body: classes.touchRow, label: classes.touchLabel },
    },
    Radio: {
      defaultProps: { iconColor: 'var(--bd-color-text-on-accent)' },
      classNames: { body: classes.touchRow, label: classes.touchLabel },
    },
    // A small switch with a visible track outline, so it reads as a control and not a radio (the row stays the 44 px tap target).
    Switch: {
      defaultProps: { size: 'sm', withThumbIndicator: false },
      classNames: { body: classes.touchRow, label: classes.touchLabel, track: controls.switchTrack },
    },
    Paper: { defaultProps: { radius: 'lg' }, classNames: { root: surfaces.card } },
    Card: { defaultProps: { radius: 'lg' }, classNames: { root: surfaces.card } },
    Divider: { classNames: { root: surfaces.divider } },
    Title: { classNames: { root: classes.title } },
    Menu: { defaultProps: { shadow: 'lg', radius: 'lg' }, classNames: { dropdown: surfaces.floating } },
    Popover: { defaultProps: { shadow: 'lg', radius: 'lg' }, classNames: { dropdown: surfaces.floating } },
    Drawer: {
      defaultProps: { shadow: 'xl', radius: 'xl' },
      // Only bottom sheets become a centered dialog on wider screens; side panels stay at their side (SF-R09).
      classNames: (_theme: unknown, props: { position?: string }) =>
        props.position === 'bottom'
          ? { inner: surfaces.sheetInner, content: `${surfaces.floating} ${surfaces.sheet}`, header: surfaces.floating }
          : { content: surfaces.floating, header: surfaces.floating },
    },
    Modal: { defaultProps: { shadow: 'xl', radius: 'xl' }, classNames: { content: surfaces.floating, header: surfaces.floating } },
    Notification: { defaultProps: { radius: 'lg' }, classNames: { root: surfaces.notification } },
  },
});
