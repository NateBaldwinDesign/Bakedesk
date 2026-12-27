/** A good's method and notes, kept in BakeDesk; the Google Doc is only a printable copy (FB-11). */
import { Alert, Box, Button, Group, List, Stack, Text, Textarea, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { ContentBusy } from '../../components/ContentBusy';
import { showSaved } from '../../components/savedToast';
import type { GoodRecord } from '../../logic/goodsContracts';
import { MAX_RECIPE_TEXT, parseMethod, parseNotes } from '../../logic/recipe';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { saveRecipeText, storeGoods } from './goodsApi';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;

interface TextValues {
  method: string;
  notes: string;
}

/** True when the good has a Google Doc but BakeDesk holds no method or notes yet: its steps may live only in the Doc. */
export const stepsOnlyInDoc = (good: GoodRecord) =>
  good.recipeDocId !== '' && !(good.recipeMethod ?? '').trim() && !(good.recipeNotes ?? '').trim();

const tooLong = (label: string) => (value: string) =>
  value.length > MAX_RECIPE_TEXT ? `Keep the ${label} under ${MAX_RECIPE_TEXT.toLocaleString('en-US')} characters.` : null;

function TextEditor({ shopId, good, onDone }: { shopId: string; good: GoodRecord; onDone: () => void }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const form = useForm<TextValues>({ initialValues: { method: good.recipeMethod ?? '', notes: good.recipeNotes ?? '' }, validate: { method: tooLong('method'), notes: tooLong('notes') } });
  const save = useMutation({
    mutationFn: (values: TextValues) => saveRecipeText(shopId, { goodId: good.goodId, ...values }),
    onSuccess: (result) => {
      storeGoods(queryClient, shopId, result);
      showSaved('Method and notes saved');
      onDone();
    },
  });

  return (
    <Box pos="relative">
      <ContentBusy visible={save.isPending} label="Saving the method and notes" />
      <form onSubmit={form.onSubmit((values) => save.mutate(values))} noValidate>
        <Stack gap="lg">
          <Textarea
            label="Method"
            description="One step per line. Start a line with ## to make a heading, like ## Dough."
            autosize
            minRows={4}
            {...form.getInputProps('method')}
          />
          <Textarea label="Notes" description="One note per line." autosize minRows={2} {...form.getInputProps('notes')} />
          {save.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t save the method and notes">
              <Text size="sm" style={wrap}>
                {errorText(save.error)}
              </Text>
            </Alert>
          )}
          <Group gap="xs">
            {/* eslint-disable-next-line no-restricted-syntax -- a second save on the good's page, kept next to its fields (D-080) */}
            <Button type="submit" disabled={!online || save.isPending}>
              Save method and notes
            </Button>
            <Button variant="subtle" onClick={onDone} disabled={save.isPending}>
              Cancel
            </Button>
          </Group>
        </Stack>
      </form>
    </Box>
  );
}

function TextView({ good }: { good: GoodRecord }) {
  const sections = parseMethod(good.recipeMethod ?? '');
  const notes = parseNotes(good.recipeNotes ?? '');
  if (sections.length === 0 && notes.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        No method or notes yet.
      </Text>
    );
  }
  return (
    <Stack gap="md">
      {sections.map((section, index) => (
        <Stack key={index} gap="xs">
          {section.heading && (
            <Title order={3} size="h5">
              {section.heading}
            </Title>
          )}
          <List type="ordered" spacing="xs" aria-label={section.heading || 'Method'}>
            {section.steps.map((step, stepIndex) => (
              <List.Item key={stepIndex} style={wrap}>
                {step}
              </List.Item>
            ))}
          </List>
        </Stack>
      ))}
      {notes.length > 0 && (
        <Stack gap="xs">
          <Title order={3} size="h5">
            Notes
          </Title>
          <List spacing="xs" aria-label="Notes">
            {notes.map((note, index) => (
              <List.Item key={index} style={wrap}>
                {note}
              </List.Item>
            ))}
          </List>
        </Stack>
      )}
    </Stack>
  );
}

export function RecipeText({
  shopId,
  good,
  editing,
  onEditingChange,
  writeBlocked,
}: {
  shopId: string;
  good: GoodRecord;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  writeBlocked: boolean;
}) {
  if (editing) return <TextEditor shopId={shopId} good={good} onDone={() => onEditingChange(false)} />;

  return (
    <Stack gap="sm">
      {stepsOnlyInDoc(good) && (
        <Alert title="The steps are still in the old Google Doc">
          <Text size="sm">They appear here once the shop script’s one-time copy step (copyRecipesFromDocs) has run. After that, write and change them here.</Text>
        </Alert>
      )}
      <TextView good={good} />
      <Group gap="xs">
        <Button variant="light" onClick={() => onEditingChange(true)} disabled={writeBlocked || stepsOnlyInDoc(good)}>
          Edit method and notes
        </Button>
      </Group>
    </Stack>
  );
}
