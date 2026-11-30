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

/** A Mantine size variable, never smaller than the 44 px tap target. */
const touch = (prefix: string, size: SizeProp) => `max(${TOUCH_TARGET}, ${getSize(size ?? 'md', prefix)})`;

type SizeProp = MantineSize | (string & {}) | number | undefined;
/** A `vars` resolver that only needs the component's `size` prop. */
const sized = (resolve: (size: SizeProp) => Record<string, Record<string, string>>): MantineThemeComponent['vars'] =>
  (_theme: unknown, props: { size?: SizeProp }) => resolve(props.size);

export const mantineTheme = createTheme({
  scale: 1,
  fontFamily: SYSTEM_FONT,
  headings: { fontFamily: SYSTEM_FONT },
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
    Badge: { defaultProps: { variant: 'filled' } },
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
    Paper: { classNames: { root: classes.raised } },
    Card: { classNames: { root: classes.raised } },
    AppShell: { classNames: { footer: classes.raised } },
    Menu: { defaultProps: { shadow: 'md' }, classNames: { dropdown: classes.raised } },
    Popover: { defaultProps: { shadow: 'md' }, classNames: { dropdown: classes.raised } },
    Drawer: { defaultProps: { shadow: 'md' }, classNames: { content: classes.raised, header: classes.raised } },
    Modal: { defaultProps: { shadow: 'md' }, classNames: { content: classes.raised, header: classes.raised } },
  },
});
