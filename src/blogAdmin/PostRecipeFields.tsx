/**
 * The post editor's recipe card (RECIPE-LINK-01, D-252): pick one of the shop's goods and the card shows its recipe.
 * It's a live link, not a copy: the recipe is edited in Goods, and the blog keeps up by itself.
 */
import { Alert, AspectRatio, Button, Group, Image, List, Paper, Select, Stack, Text, Title } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import { IconExternalLink } from '@tabler/icons-react';
import type { BlogRecipeGood } from '../logic/blogContracts';
import { readableMinutes, type PostRecipe, type RecipeGroup } from '../logic/postRecipe';
import { SITE } from '../siteConfig';
import { STATUS_COLOR } from '../theme/shopTheme';
import { blogErrorText, useRecipeGoods } from './blogAdminApi';
import type { PostFormValues } from './postForm';

const wrap = { overflowWrap: 'anywhere' } as const;
const NONE = '';

/** The good's Recipe tab in the shop admin, where its recipe is edited. */
export const goodRecipeHref = (goodId: string) => `${SITE.shopOrigin}/admin/good?id=${encodeURIComponent(goodId)}&tab=recipe`;

function Groups({ groups, ordered }: { groups: readonly RecipeGroup[]; ordered: boolean }) {
  return (
    <Stack gap="xs">
      {groups.map((group, at) => (
        <Stack key={at} gap={4}>
          {group.heading && (
            <Text fw={600} size="sm" style={wrap}>
              {group.heading}
            </Text>
          )}
          <List type={ordered ? 'ordered' : 'unordered'} size="sm" spacing={4}>
            {group.items.map((item, line) => (
              <List.Item key={line} style={wrap}>
                {item}
              </List.Item>
            ))}
          </List>
        </Stack>
      ))}
    </Stack>
  );
}

/** What readers will see on the card, read-only. */
function CardPreview({ card }: { card: PostRecipe }) {
  const facts = [
    card.yield ? `Makes ${card.yield}` : '',
    card.prepMinutes ? `Prep ${readableMinutes(card.prepMinutes)}` : '',
    card.cookMinutes ? `Bake ${readableMinutes(card.cookMinutes)}` : '',
  ].filter(Boolean);
  return (
    <Paper withBorder p="md" radius="md" aria-label="Recipe card preview" component="section">
      <Stack gap="md">
        {card.imageUrl && (
          <AspectRatio ratio={3 / 2}>
            <Image src={card.imageUrl} alt={`${card.name} photo`} radius="sm" />
          </AspectRatio>
        )}
        <Stack gap={4}>
          <Title order={3} size="h4" style={wrap}>
            {card.name}
          </Title>
          {card.description && (
            <Text size="sm" style={wrap}>
              {card.description}
            </Text>
          )}
          {facts.length > 0 && (
            <Text size="sm" c="dimmed">
              {facts.join(' · ')}
            </Text>
          )}
        </Stack>
        <Stack gap="xs">
          <Title order={4} size="h5">
            Ingredients
          </Title>
          <Groups groups={card.ingredients} ordered={false} />
        </Stack>
        <Stack gap="xs">
          <Title order={4} size="h5">
            Steps
          </Title>
          <Groups groups={card.steps} ordered />
        </Stack>
        {card.notes.length > 0 && (
          <Stack gap="xs">
            <Title order={4} size="h5">
              Notes
            </Title>
            <List size="sm" spacing={4}>
              {card.notes.map((note, at) => (
                <List.Item key={at} style={wrap}>
                  {note}
                </List.Item>
              ))}
            </List>
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}

/** Why a picked good shows no card yet, in plain words. */
function noCardText(good: BlogRecipeGood): string {
  return good.stepsInDoc
    ? `${good.name}’s steps are only in its recipe Google Doc. Open its Recipe tab in Goods and bring the steps in from the Doc, then the card shows here.`
    : `${good.name} needs at least one ingredient and one step in its Recipe tab in Goods before the card shows.`;
}

function PickedRecipe({ good }: { good: BlogRecipeGood }) {
  return (
    <Stack gap="sm">
      {good.card ? (
        <CardPreview card={good.card} />
      ) : (
        <Alert color={STATUS_COLOR.warning} title="No recipe card yet">
          <Text size="sm" style={wrap}>
            {noCardText(good)}
          </Text>
        </Alert>
      )}
      <Group>
        <Button
          component="a"
          href={goodRecipeHref(good.goodId)}
          target="_blank"
          rel="noopener"
          variant="light"
          size="compact-sm"
          rightSection={<IconExternalLink aria-hidden size={16} />}
        >
          Edit in Goods
        </Button>
      </Group>
    </Stack>
  );
}

export function PostRecipeFields({ form, shopId }: { form: UseFormReturnType<PostFormValues>; shopId: string }) {
  const goods = useRecipeGoods(shopId);
  const goodId = form.values.recipeGoodId;
  const picked = goods.data?.goods.find((good) => good.goodId === goodId);

  return (
    <Stack gap="lg" component="section" aria-labelledby="post-recipe-title">
      <Stack gap={4}>
        <Title order={2} size="h3" id="post-recipe-title">
          Recipe card
        </Title>
        <Text size="sm" c="dimmed" style={wrap}>
          Readers get a Jump to recipe link at the top of the post and a card they can print. The card comes from a good’s
          recipe and keeps up when you change it in Goods.
        </Text>
      </Stack>
      {goods.isPending && <Select label="Recipe" data={[]} disabled placeholder="Loading your recipes…" />}
      {goods.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your recipes">
          <Stack gap="sm" align="flex-start">
            <Text size="sm" style={wrap}>
              {blogErrorText(goods.error)}
            </Text>
            <Button variant="light" onClick={() => void goods.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
      {goods.isSuccess && (
        <>
          <Select
            label="Recipe"
            description={
              goods.data.goods.length === 0
                ? 'None of your goods has a recipe yet. Add ingredients and steps to a good’s Recipe tab in Goods first.'
                : 'Pick the good whose recipe this post shares.'
            }
            data={[
              { value: NONE, label: 'None' },
              ...goods.data.goods.map((good) => ({ value: good.goodId, label: good.card ? good.name : `${good.name} (no card yet)` })),
            ]}
            value={goodId}
            onChange={(value) => form.setFieldValue('recipeGoodId', value ?? NONE)}
            allowDeselect={false}
            searchable
          />
          {picked && <PickedRecipe good={picked} />}
          {goodId !== NONE && !picked && (
            <Alert color={STATUS_COLOR.warning} title="This recipe isn’t there anymore">
              <Text size="sm" style={wrap}>
                The good this post linked was deleted or no longer has a recipe, so readers see no card. Pick another
                recipe, or None.
              </Text>
            </Alert>
          )}
        </>
      )}
    </Stack>
  );
}
