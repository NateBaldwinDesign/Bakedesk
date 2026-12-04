/** The drop's own colors (DR-02). Its own lazy chunk, so Chromagentic loads only once the switch is on (D-131). */
import { useEffect } from 'react';
import type { UseFormReturnType } from '@mantine/form';
import { DEFAULT_ACCENT, DEFAULT_TINT, resolveBackground } from '../../logic/theme';
import { ColorChoices } from '../settings/ColorChoices';
import { useShopSettings } from '../settings/settingsApi';
import type { DropFormValues } from './dropForm';

export function DropColorChoices({ shopId, form }: { shopId: string; form: UseFormReturnType<DropFormValues> }) {
  const { accent, tint, exactLight, exactDark, secondary } = form.values;
  // Drops keep the shop's background lightness and card contrast, so the preview uses them too (D-147).
  const background = resolveBackground(useShopSettings(shopId).data?.settings ?? {});
  const blank = accent === '' && tint === '';

  useEffect(() => {
    if (blank) form.setValues({ accent: DEFAULT_ACCENT, tint: DEFAULT_TINT });
  }, [blank, form]);

  return (
    <ColorChoices
      accent={accent}
      tint={tint}
      exact={{ light: exactLight, dark: exactDark }}
      secondary={secondary.trim() === '' ? 'none' : secondary}
      onAccentChange={(value) => form.setFieldValue('accent', value)}
      onTintChange={(value) => form.setFieldValue('tint', value)}
      onExactChange={(exact) => form.setValues({ exactLight: exact.light, exactDark: exact.dark })}
      onSecondaryChange={(value) => form.setFieldValue('secondary', value === 'none' ? '' : value)}
      background={background}
    />
  );
}
