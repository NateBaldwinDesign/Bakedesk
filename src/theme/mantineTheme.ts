/**
 * The static part of the Mantine theme: sizes, type and component defaults (plan Section 14.2).
 * No color values here; colors come from the shop theme (src/theme/shopTheme.ts).
 */
// Type-only imports: `Component.extend()` would pull every themed component into the first-load bundle.
import { createTheme, getFontSize, getSize, type MantineSize, type MantineThemeComponent } from '@mantine/core';
import classes from './components.module.css';

/** Apple's minimum tap target. */
export const TOUCH_TARGET = '2.75rem';
/** iOS zooms into inputs with text smaller than 16 px. */
export const MIN_INPUT_FONT = '1rem';

const SYSTEM_FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji'";

/** Bitter, a sturdy slab serif echoing a farmstand sign, for headings only (D-042). Body text stays the system font. */
export const HEADING_FONT = "'Bitter Variable', Rockwell, 'Roboto Slab', Georgia, serif";

/** A Mantine size variable, never smaller than the 44 px tap target. */
const touch = (prefix: string, size: SizeProp) => `max(${TOUCH_TARGET}, ${getSize(size ?? 'md', prefix)})`;

type SizeProp = MantineSize | (string & {}) | number | undefined;
/** A `vars` resolver that only needs the component's `size` prop. */
const sized = (resolve: (size: SizeProp) => Record<string, Record<string, string>>): MantineThemeComponent['vars'] =>
  (_theme: unknown, props: { size?: SizeProp }) => resolve(props.size);

export const mantineTheme = createTheme({
  scale: 1,
  fontFamily: SYSTEM_FONT,
  headings: {
    fontFamily: HEADING_FONT,
    fontWeight: '650',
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
    // `variant: 'filled'` sends the default look through the shop's variantColorResolver,
    // so text on the accent uses Chromagentic's on-accent color instead of Mantine's fixed white.
    Button: {
      defaultProps: { variant: 'filled' },
      vars: sized((size) => ({ root: { '--button-height': touch('button-height', size) } })),
    },
    ActionIcon: {
      defaultProps: { variant: 'filled' },
      vars: sized((size) => ({ root: { '--ai-size': touch('ai-size', size) } })),
    },
    Chip: {
      defaultProps: { variant: 'filled' },
      vars: sized((size) => ({ root: { '--chip-size': touch('chip-size', size) } })),
    },
    // Soft tinted badges in sentence case read as labels, not Material chips.
    Badge: { defaultProps: { variant: 'light' }, classNames: { root: classes.badge } },
    ThemeIcon: { defaultProps: { variant: 'filled' } },
    Combobox: { classNames: { option: classes.option } },
    Select: { classNames: { option: classes.option } },
    MultiSelect: { classNames: { option: classes.option } },
    Autocomplete: { classNames: { option: classes.option } },
    TagsInput: { classNames: { option: classes.option } },
    Stepper: { vars: () => ({ root: { '--stepper-icon-color': 'var(--bd-color-text-on-accent)' } }) },
    // Every text-style input (TextInput, Textarea, NumberInput, Select, DatePickerInput and so on) is built on Input.
    Input: {
      vars: sized((size) => ({
        wrapper: {
          '--input-height': touch('input-height', size),
          '--input-fz': `max(${MIN_INPUT_FONT}, ${getFontSize(size ?? 'md')})`,
        },
      })),
    },
    SegmentedControl: { classNames: { label: classes.touchControl } },
    Tabs: { classNames: { tab: classes.touchControl } },
    Checkbox: {
      defaultProps: { iconColor: 'var(--bd-color-text-on-accent)' },
      classNames: { body: classes.touchRow, label: classes.touchLabel },
    },
    Radio: {
      defaultProps: { iconColor: 'var(--bd-color-text-on-accent)' },
      classNames: { body: classes.touchRow, label: classes.touchLabel },
    },
    Switch: { classNames: { body: classes.touchRow, label: classes.touchLabel } },
    Paper: { defaultProps: { radius: 'lg' }, classNames: { root: classes.raised } },
    Card: { defaultProps: { radius: 'lg' }, classNames: { root: classes.raised } },
    Title: { classNames: { root: classes.title } },
    AppShell: { classNames: { footer: classes.raised } },
    Menu: { defaultProps: { shadow: 'md' }, classNames: { dropdown: classes.raised } },
    Popover: { defaultProps: { shadow: 'md' }, classNames: { dropdown: classes.raised } },
    Drawer: { defaultProps: { shadow: 'md', radius: 'xl' }, classNames: { content: classes.raised, header: classes.raised } },
    Modal: { defaultProps: { shadow: 'md', radius: 'xl' }, classNames: { content: classes.raised, header: classes.raised } },
  },
});
