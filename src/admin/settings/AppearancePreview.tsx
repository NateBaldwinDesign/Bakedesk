import type { CSSProperties } from 'react';
import { Group } from '@mantine/core';
import type { ColorSchemeName, ShopTheme } from '../../logic/contracts';
import { bakedeskVariables } from '../../theme/shopTheme';
import classes from './AppearancePreview.module.css';

const MODE_LABEL: Record<ColorSchemeName, string> = { light: 'Light mode', dark: 'Dark mode' };

/** One mode of the preview: plain elements painted with the preview theme's role variables. */
function PreviewPanel({ theme, mode }: { theme: ShopTheme; mode: ColorSchemeName }) {
  return (
    <section
      aria-label={`${MODE_LABEL[mode]} preview`}
      className={classes.panel}
      style={bakedeskVariables(theme.roles[mode]) as CSSProperties}
    >
      <div className={classes.card}>
        <span className={classes.eyebrow}>Our story</span>
        <strong>{MODE_LABEL[mode]}</strong>
        <span className={classes.subtle}>Sourdough loaf · pickup Saturday</span>
        <span className={classes.chip}>Paid</span>
        <span className={classes.link}>View invoice</span>
        <span className={classes.button} aria-hidden>
          Save
        </span>
      </div>
    </section>
  );
}

/** Light and dark side by side, so the baker sees both before saving (plan Section 15.6). */
export function AppearancePreview({ theme }: { theme: ShopTheme }) {
  return (
    <Group align="stretch" gap="sm" wrap="wrap">
      <PreviewPanel theme={theme} mode="light" />
      <PreviewPanel theme={theme} mode="dark" />
    </Group>
  );
}
