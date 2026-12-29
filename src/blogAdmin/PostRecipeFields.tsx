/**
 * The post editor's recipe card (BLOG-24, D-250): typed in, or started from one of the shop's recipes. Starting from
 * a recipe copies it into the card; the shop's own recipe stays private and unchanged.
 */
import { useState } from 'react';
import { Alert, Button, Checkbox, Group, NumberInput, Select, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import { useMutation } from '@tanstack/react-query';
import { RECIPE_LIMITS, type PostRecipe } from '../logic/postRecipe';
import { STATUS_COLOR } from '../theme/shopTheme';
import { blogErrorText, recipeFromGood, useRecipeSources } from './blogAdminApi';
import { recipeFormValues, type PostFormValues } from './postForm';

const wrap = { overflowWrap: 'anywhere' } as const;
const LIST_HELP = 'Start a line with ## to add a heading, like “## Crust”.';

function StartFromRecipe({ shopId, online, onFill }: { shopId: string; online: boolean; onFill: (recipe: PostRecipe) => void }) {
  const sources = useRecipeSources(shopId, true);
  const [goodId, setGoodId] = useState<string | null>(null);
  const fill = useMutation({ mutationFn: (id: string) => recipeFromGood(shopId, id), onSuccess: onFill });

  if (sources.isPending) {
    return <Select label="Start from a recipe" data={[]} disabled placeholder="Loading your recipes…" />;
  }
  if (sources.isError) {
    return (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your recipes">
        <Stack gap="sm" align="flex-start">
          <Text size="sm" style={wrap}>
            {blogErrorText(sources.error)} You can still type the recipe below.
          </Text>
          <Button variant="light" onClick={() => void sources.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  }
  if (sources.data.goods.length === 0) {
    return (
      <Text size="sm" c="dimmed" style={wrap}>
        None of your goods has a recipe yet. Type the recipe below, or add one to a good in the shop admin first.
      </Text>
    );
  }
  return (
    <Stack gap="xs">
      <Group align="flex-end" wrap="wrap" gap="sm">
        <Select
          label="Start from a recipe"
          description="Copies a good’s ingredients and steps into the card, replacing what’s there. Changes here stay on this post."
          placeholder="Pick a good"
          data={sources.data.goods.map((good) => ({ value: good.goodId, label: good.name }))}
          value={goodId}
          onChange={setGoodId}
          searchable
          style={{ flex: '1 1 16rem' }}
        />
        <Button variant="default" size="compact-sm" disabled={!goodId || !online} loading={fill.isPending} onClick={() => goodId && fill.mutate(goodId)}>
          Fill the card
        </Button>
      </Group>
      {fill.isError && (
        <Text size="sm" c={STATUS_COLOR.error} role="alert" style={wrap}>
          {blogErrorText(fill.error)}
        </Text>
      )}
    </Stack>
  );
}

export function PostRecipeFields({ form, shopId, online }: { form: UseFormReturnType<PostFormValues>; shopId: string; online: boolean }) {
  const minutes = { min: 0, max: RECIPE_LIMITS.minutes, allowDecimal: false, allowNegative: false, suffix: ' min', miw: 140 } as const;
  return (
    <Stack gap="lg" component="section" aria-labelledby="post-recipe-title">
      <Stack gap={4}>
        <Title order={2} size="h3" id="post-recipe-title">
          Recipe card
        </Title>
        <Checkbox
          label="Add a recipe card"
          description="Readers get a Jump to recipe link at the top of the post and a card they can print. Search engines can show it as a recipe."
          {...form.getInputProps('recipeOn', { type: 'checkbox' })}
        />
      </Stack>
      {form.values.recipeOn && (
        <>
          <StartFromRecipe shopId={shopId} online={online} onFill={(recipe) => form.setValues({ ...recipeFormValues(recipe) })} />
          <TextInput label="Recipe name" maxLength={RECIPE_LIMITS.name} {...form.getInputProps('recipeName')} />
          <Textarea
            label="Short description"
            description="Optional. A sentence about the recipe, for the card and search results."
            autosize
            minRows={2}
            maxLength={RECIPE_LIMITS.description}
            {...form.getInputProps('recipeDescription')}
          />
          <TextInput label="Makes" description="Optional. Like “1 pie” or “12 rolls”." maxLength={RECIPE_LIMITS.yield} {...form.getInputProps('recipeYield')} />
          <Group grow align="flex-start" wrap="wrap">
            <NumberInput label="Prep time" description="Optional, in minutes." {...minutes} {...form.getInputProps('recipePrep')} />
            <NumberInput label="Cook time" description="Optional, in minutes." {...minutes} {...form.getInputProps('recipeCook')} />
          </Group>
          <Textarea label="Ingredients" description={`One per line, like “2 cups flour”. ${LIST_HELP}`} autosize minRows={5} {...form.getInputProps('recipeIngredients')} />
          <Textarea label="Steps" description={`One step per line, in order. ${LIST_HELP}`} autosize minRows={5} {...form.getInputProps('recipeSteps')} />
          <Textarea label="Notes" description="Optional. One note per line, like how to store it or swaps." autosize minRows={2} {...form.getInputProps('recipeNotes')} />
        </>
      )}
    </Stack>
  );
}
