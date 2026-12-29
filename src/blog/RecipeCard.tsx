/**
 * A post's recipe card (BLOG-24, D-250): plain HTML like the rest of the post page. Jump to recipe links to it by
 * `RECIPE_CARD_ID`; the Print recipe button stays hidden until the blog's script can print just the card.
 * BLOG-23's ads may go before the card (`data-recipe-card`), never inside it.
 */
import { Box, Button, Group, List, Stack, Text, Title } from '@mantine/core';
import { IconArrowDown, IconPrinter } from '@tabler/icons-react';
import { readableMinutes, totalMinutes, type PostRecipe, type RecipeGroup } from '../logic/postRecipe';
import classes from '../storefront/Storefront.module.css';
import blog from './Blog.module.css';
import { PRINT_RECIPE_ATTRIBUTE, RECIPE_CARD_ID } from './postParts';

/** Near the top of a post with a recipe: a plain link down to the card, so it works without JavaScript. */
export function JumpToRecipe() {
  return (
    <Group>
      <Button component="a" href={`#${RECIPE_CARD_ID}`} variant="filled" leftSection={<IconArrowDown size={18} aria-hidden />}>
        Jump to recipe
      </Button>
    </Group>
  );
}

function RecipeFacts({ recipe }: { recipe: PostRecipe }) {
  const total = totalMinutes(recipe);
  const facts = [
    ...(recipe.prepMinutes !== null ? [['Prep time', readableMinutes(recipe.prepMinutes)]] : []),
    ...(recipe.cookMinutes !== null ? [['Cook time', readableMinutes(recipe.cookMinutes)]] : []),
    ...(total !== null && recipe.prepMinutes !== null && recipe.cookMinutes !== null ? [['Total time', readableMinutes(total)]] : []),
    ...(recipe.yield ? [['Makes', recipe.yield]] : []),
  ];
  if (facts.length === 0) return null;
  return (
    <dl className={blog.recipeFacts}>
      {facts.map(([term, value]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One part of the card: its own heading, then each group with an optional smaller heading. Steps keep counting. */
function RecipeGroups({ title, groups, ordered }: { title: string; groups: readonly RecipeGroup[]; ordered: boolean }) {
  const starts = groups.map((_, at) => 1 + groups.slice(0, at).reduce((sum, group) => sum + group.items.length, 0));
  return (
    <Stack gap="sm">
      <Title order={3}>{title}</Title>
      {groups.map((group, at) => {
        const start = starts[at];
        return (
          <Stack key={at} gap="xs">
            {group.heading && <Title order={4}>{group.heading}</Title>}
            <List type={ordered ? 'ordered' : 'unordered'} spacing="xs" className={blog.recipeList} {...(ordered ? { start } : {})}>
              {group.items.map((item, line) => (
                <List.Item key={line}>{item}</List.Item>
              ))}
            </List>
          </Stack>
        );
      })}
    </Stack>
  );
}

export function RecipeCard({ recipe }: { recipe: PostRecipe }) {
  return (
    <Box component="section" id={RECIPE_CARD_ID} data-recipe-card="" aria-labelledby="recipe-title" className={blog.recipeCard}>
      {recipe.imageUrl && <img src={recipe.imageUrl} alt="" loading="lazy" className={blog.recipePhoto} data-recipe-photo="" />}
      <Stack gap="lg" className={blog.recipeBody}>
        <Stack gap="xs">
          <Text className={classes.eyebrow}>Recipe</Text>
          <Title order={2} id="recipe-title" className={classes.wrap}>
            {recipe.name}
          </Title>
          {recipe.description && <Text className={classes.wrap}>{recipe.description}</Text>}
        </Stack>
        <RecipeFacts recipe={recipe} />
        <div hidden {...{ [PRINT_RECIPE_ATTRIBUTE]: '' }}>
          <Button type="button" variant="default" leftSection={<IconPrinter size={18} aria-hidden />}>
            Print recipe
          </Button>
        </div>
        <RecipeGroups title="Ingredients" groups={recipe.ingredients} ordered={false} />
        <RecipeGroups title="Steps" groups={recipe.steps} ordered />
        {recipe.notes.length > 0 && (
          <Stack gap="sm">
            <Title order={3}>Notes</Title>
            {recipe.notes.map((note, at) => (
              <Text key={at} className={classes.wrap}>
                {note}
              </Text>
            ))}
          </Stack>
        )}
      </Stack>
    </Box>
  );
}
