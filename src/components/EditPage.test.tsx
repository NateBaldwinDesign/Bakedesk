import { useState } from 'react';
import { Textarea, TextInput } from '@mantine/core';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, Link, RouterProvider, useNavigate } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { AFTER_SAVE, EditPage } from './EditPage';

function NameForm({ onSave }: { onSave: (name: string) => void }) {
  const [saved, setSaved] = useState('Ada');
  const [name, setName] = useState(saved);
  return (
    <EditPage
      back={<Link to="/other">Back</Link>}
      title="Your name"
      feedback={<p>You’re offline.</p>}
      save={{
        label: 'Save name',
        dirty: name !== saved,
        saving: false,
        onSubmit: (event) => {
          event.preventDefault();
          setSaved(name);
          onSave(name);
        },
      }}
    >
      <TextInput label="Name" value={name} onChange={(event) => setName(event.currentTarget.value)} />
    </EditPage>
  );
}

function renderPage(onSave = vi.fn(), colorScheme: 'light' | 'dark' = 'light') {
  const router = createMemoryRouter(
    [
      { path: '/', element: <NameForm onSave={onSave} /> },
      { path: '/other', element: <p>Other page</p> },
    ],
    { initialEntries: ['/'] },
  );
  renderWithProviders(<RouterProvider router={router} />, { colorScheme, accent: '#2255aa' });
  return { onSave };
}

const saveButton = () => screen.getByRole('button', { name: 'Save name' });

describe('EditPage', () => {
  it.each(['light', 'dark'] as const)('keeps Save greyed out until something changes, then saves (%s)', async (scheme) => {
    const { onSave } = renderPage(vi.fn(), scheme);
    expect(screen.getAllByRole('button', { name: 'Save name' })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Your name' })).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    expect(screen.getByText('You’re offline.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Grace' } });
    expect(saveButton()).toBeEnabled();
    fireEvent.click(saveButton());

    expect(onSave).toHaveBeenCalledWith('Grace');
    await waitFor(() => expect(saveButton()).toBeDisabled());
  });

  it('asks before leaving with unsaved changes', async () => {
    renderPage();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Grace' } });
    fireEvent.click(screen.getByRole('link', { name: 'Back' }));

    expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Name')).toHaveValue('Grace');

    fireEvent.click(screen.getByRole('link', { name: 'Back' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Leave' }));
    expect(await screen.findByText('Other page')).toBeInTheDocument();
  });

  it('leaves without asking when nothing changed', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('link', { name: 'Back' }));
    expect(await screen.findByText('Other page')).toBeInTheDocument();
  });

  it('moves to the first field that needs fixing when Save stops', async () => {
    function PriceForm() {
      const [error, setError] = useState<string | null>(null);
      return (
        <EditPage
          back={null}
          title="New good"
          save={{
            label: 'Save good',
            dirty: true,
            saving: false,
            onSubmit: (event) => {
              event.preventDefault();
              setError('Add a price.');
            },
          }}
        >
          <TextInput label="Name" defaultValue="Box" />
          <TextInput label="Price" error={error} />
        </EditPage>
      );
    }
    renderWithProviders(<PriceForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Save good' }));
    await waitFor(() => expect(screen.getByLabelText('Price')).toHaveFocus());
  });

  it('moves on without asking when Save leaves the page straight away', async () => {
    function SaveAndGo() {
      const navigate = useNavigate();
      const [saved, setSaved] = useState('Ada');
      const [name, setName] = useState(saved);
      return (
        <EditPage
          back={<Link to="/other">Back</Link>}
          title="Your name"
          save={{
            label: 'Save name',
            dirty: name !== saved,
            saving: false,
            onSubmit: (event) => {
              event.preventDefault();
              setSaved(name);
              void navigate('/other', AFTER_SAVE);
            },
          }}
        >
          <TextInput label="Name" value={name} onChange={(event) => setName(event.currentTarget.value)} />
        </EditPage>
      );
    }
    const router = createMemoryRouter(
      [
        { path: '/', element: <SaveAndGo /> },
        { path: '/other', element: <p>Other page</p> },
      ],
      { initialEntries: ['/'] },
    );
    renderWithProviders(<RouterProvider router={router} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Grace' } });
    fireEvent.click(saveButton());

    expect(await screen.findByText('Other page')).toBeInTheDocument();
    expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument();
  });

  it('keeps Enter from saving in a one-line field, but not in a multi-line box or on a button', () => {
    renderWithProviders(
      <EditPage back={null} title="Notes" save={{ label: 'Save notes', dirty: true, saving: false, onSubmit: vi.fn() }}>
        <TextInput label="Title" />
        <Textarea label="Notes" />
      </EditPage>,
    );
    const enter = { key: 'Enter', code: 'Enter' };
    // fireEvent returns false when the page cancelled what the browser would do (save the form).
    expect(fireEvent.keyDown(screen.getByLabelText('Title'), enter)).toBe(false);
    expect(fireEvent.keyDown(screen.getByLabelText('Notes'), enter)).toBe(true);
    expect(fireEvent.keyDown(screen.getByRole('button', { name: 'Save notes' }), enter)).toBe(true);
    expect(fireEvent.keyDown(screen.getByLabelText('Title'), { key: 'a' })).toBe(true);
  });

  it('has no Save button while loading', () => {
    renderWithProviders(
      <EditPage back={null} title="Loading page">
        <p>Loading</p>
      </EditPage>,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('can offer a second action, and a main one that runs with nothing changed (BLOG-07)', () => {
    const publish = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const draft = vi.fn();
    renderWithProviders(
      <EditPage back={null} title="Post" save={{ label: 'Publish', onSubmit: publish, dirty: false, ready: true, saving: false, secondary: { label: 'Save draft', onClick: draft } }}>
        <p>Writing</p>
      </EditPage>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(draft).toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(publish).toHaveBeenCalled();
  });
});
