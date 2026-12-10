import { z } from 'zod';

export const MAX_GOOD_OPTIONS = 20;
export const goodOptionSchema = z.string().trim().min(1, 'Name each option.').max(80, 'Keep each option under 80 characters.');
export const goodOptionsSchema = z.array(goodOptionSchema).max(MAX_GOOD_OPTIONS, `A good can have up to ${MAX_GOOD_OPTIONS} options.`)
  .refine((options) => new Set(options.map((option) => option.toLowerCase())).size === options.length, 'Give each option a different name.');

/** The object format distinguishes these choices from dormant, price-changing legacy groups. */
export const goodOptionsCellSchema = z.string().transform((text, ctx) => {
  if (!text.trim()) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    ctx.addIssue({ code: 'custom', message: 'The options list must be valid JSON.' });
    return z.NEVER;
  }
  if (Array.isArray(value)) return undefined;
  const parsed = z.object({ choices: goodOptionsSchema }).safeParse(value);
  if (!parsed.success) {
    ctx.addIssue({ code: 'custom', message: 'Options must contain a choices list with up to 20 different, nonempty names of at most 80 characters.' });
    return z.NEVER;
  }
  return parsed.data.choices;
});

export const optionVariant = (option: string): string => `Option: ${option}`;

export const optionItemName = (name: string, option?: string): string => option ? `${name} (${option})` : name;

/** New options lose only their storage marker; historical choices keep their descriptive labels. */
export const savedOptionItemName = (name: string, variant: string): string =>
  optionItemName(name, variant.startsWith('Option: ') ? variant.slice('Option: '.length) : variant);

export function optionProblem(good: { name: string; options?: readonly string[] }, option: string | undefined): string | null {
  const options = good.options ?? [];
  if (!option) return options.length ? `Choose an option for ${good.name}.` : null;
  return options.includes(option) ? null : `That option for ${good.name} is no longer offered. Choose an offered option.`;
}
