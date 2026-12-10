/** The Ingredient name field: suggests matching names after 3 letters, while any new name can still be typed (INGREDIENTS-01). */
import { useMemo } from 'react';
import { Autocomplete, type AutocompleteProps } from '@mantine/core';
import { suggestIngredients, type LibraryEntry } from '../../logic/ingredientNames';

export interface IngredientNameInputProps extends Omit<AutocompleteProps, 'data' | 'filter' | 'value'> {
  value: string;
  library: readonly LibraryEntry[];
  /** Names not to suggest, such as the one being renamed. */
  exclude?: readonly string[];
}

export function IngredientNameInput({ value, library, exclude, ...props }: IngredientNameInputProps) {
  const data = useMemo(() => suggestIngredients(library, value, { exclude }), [library, value, exclude]);
  // The list is already matched and ranked; Mantine shouldn't filter it again.
  return <Autocomplete {...props} value={value} data={data} filter={({ options }) => options} autoComplete="off" maxLength={80} />;
}
