/** The bottom sheet for adding or editing a category or tag (BK-07). Used by Settings and by the good editor's "Add new…". */
import { Alert, Drawer, Stack, Switch, Text, Textarea, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { ApiError, friendlyError } from '../../api/client';
import { SheetSave } from '../../components/SheetSave';
import { useOnline } from '../../components/OfflineBanner';
import { STATUS_COLOR } from '../../theme/shopTheme';

export interface NameValues {
  name: string;
  description: string;
  active: boolean;
}

export interface NameSheetProps {
  opened: boolean;
  /** "category" or "tag", used in the title, labels and messages. */
  noun: 'category' | 'tag';
  /** Null to add a new one. */
  item: NameValues | null;
  /** Categories have a description customers see; tags don't. */
  withDescription?: boolean;
  saving: boolean;
  error: unknown;
  onSave: (values: NameValues) => void;
  onClose: () => void;
}

const MAX_NAME = { category: 80, tag: 40 } as const;

function NameForm({ noun, item, withDescription = false, saving, error, onSave }: Omit<NameSheetProps, 'opened' | 'onClose'>) {
  const online = useOnline();
  const form = useForm<NameValues>({
    initialValues: item ?? { name: '', description: '', active: true },
    validate: { name: (value) => (value.trim() === '' ? 'Add a name.' : null) },
  });
  return (
    <form
      onSubmit={(event) => {
        // The good editor's own form is outside this sheet; keep this save to itself.
        event.stopPropagation();
        form.onSubmit((values) => onSave({ ...values, name: values.name.trim(), description: values.description.trim() }))(event);
      }}
      noValidate
    >
      <Stack gap="md">
        <TextInput
          label="Name"
          placeholder={noun === 'category' ? 'Sourdough bread' : 'Gluten free'}
          maxLength={MAX_NAME[noun]}
          data-autofocus
          {...form.getInputProps('name')}
        />
        {withDescription && (
          <Textarea
            label="Description"
            description="Optional. Customers see it above this category's goods."
            autosize
            minRows={2}
            maxLength={500}
            {...form.getInputProps('description')}
          />
        )}
        {item && (
          <Switch
            label="Show on storefront"
            description={`Turn off to hide this ${noun} without deleting it. Goods keep it.`}
            {...form.getInputProps('active', { type: 'checkbox' })}
          />
        )}
        {error !== null && error !== undefined && (
          <Alert color={STATUS_COLOR.error} title={`Couldn’t save the ${noun}`}>
            {error instanceof ApiError ? error.message : friendlyError(error)}
          </Alert>
        )}
        {/* A new one needs the shop script to give it an ID; changes to one already saved go out later (D-134). */}
        {!online && item === null && <Text size="sm">You’re offline. Connect to the internet to add a {noun}.</Text>}
        <SheetSave label={`Save ${noun}`} saving={saving} disabled={!online && item === null} />
      </Stack>
    </form>
  );
}

export function NameSheet({ opened, onClose, ...props }: NameSheetProps) {
  const title = `${props.item ? 'Edit' : 'Add a'} ${props.noun}`;
  return (
    <Drawer opened={opened} onClose={onClose} position="bottom" title={title}>
      {opened && <NameForm key={props.item?.name ?? 'new'} {...props} />}
    </Drawer>
  );
}
