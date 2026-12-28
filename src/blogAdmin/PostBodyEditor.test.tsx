import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { pointAtBlogAdminManifest } from './blogAdminApp';
import PostBodyEditor from './PostBodyEditor';
import PhotoBlockDialog from './PhotoBlockDialog';
import { PhotoBlock } from './photoBlock';
import { VideoBlock } from './videoBlock';

describe('post writing (BLOG-05)', () => {
  it.each(['light', 'dark'] as const)('shows the writing with its toolbar in %s mode', async (colorScheme) => {
    renderWithProviders(<PostBodyEditor value="<h2>Butter</h2><p>Keep it cold.</p>" onChange={() => {}} uploadPhoto={async () => ''} />, { colorScheme });
    expect(await screen.findByRole('textbox', { name: 'Writing' })).toHaveTextContent('Keep it cold.');
    expect(screen.getByRole('heading', { name: 'Butter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bold' })).toBeInTheDocument();
  });

  it('gives the Home Screen app the blog admin’s own name and start page', () => {
    document.head.innerHTML = '<link rel="manifest" href="/manifest.webmanifest"><meta name="apple-mobile-web-app-title" content="Annathan Farms">';
    pointAtBlogAdminManifest(document, '/');
    expect(document.querySelector('link[rel="manifest"]')).toHaveAttribute('href', '/blog-admin.webmanifest');
    expect(document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute('content')).toMatch(/ Blog$/);
    document.head.innerHTML = '';
  });
});

describe('Photos block (BLOG-09)', () => {
  const saved =
    '<figure data-photos="" data-count="2" data-shape="square"><img src="https://x.test/a.jpg" alt="Dough"><img src="https://x.test/b.jpg" alt="Loaf"><figcaption>Mix, then bake.</figcaption></figure>';

  it('keeps a saved row of photos, their descriptions, shape and caption exactly', () => {
    const editor = new Editor({ extensions: [StarterKit, PhotoBlock], content: saved });
    expect(editor.getHTML()).toBe(saved);
    editor.destroy();
  });

  it('reads at most three photos and an unknown shape as the original', () => {
    const editor = new Editor({
      extensions: [StarterKit, PhotoBlock],
      content: `<figure data-photos data-shape="odd">${'<img src="https://x.test/p.jpg" alt="">'.repeat(4)}</figure>`,
    });
    expect(editor.getHTML()).toBe(`<figure data-photos="" data-count="3" data-shape="original">${'<img src="https://x.test/p.jpg" alt="">'.repeat(3)}</figure>`);
    editor.destroy();
  });

  it('opens the Photos dialog from the toolbar, with nothing to add until a photo is chosen', async () => {
    renderWithProviders(<PostBodyEditor value="<p>Hi</p>" onChange={() => {}} uploadPhoto={async () => ''} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Photos' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add photos' });
    expect(within(dialog).getByRole('button', { name: 'Add to post' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Choose a photo' })).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('changes descriptions and the caption, and removes a photo, in %s mode', async (colorScheme) => {
    const onSave = vi.fn();
    renderWithProviders(
      <PhotoBlockDialog
        initial={{ photos: [{ src: 'https://x.test/a.jpg', alt: '' }, { src: 'https://x.test/b.jpg', alt: '' }], caption: '', shape: 'square' }}
        uploadPhoto={async () => ''}
        onSave={onSave}
        onClose={() => {}}
      />,
      { colorScheme },
    );
    const shapes = screen.getByRole('radiogroup', { name: 'Shape' });
    expect(within(shapes).getByRole('radio', { name: 'Square' })).toBeChecked();
    await userEvent.click(within(shapes).getByRole('radio', { name: 'Wide' }));
    expect(within(shapes).getByRole('radio', { name: 'Wide' })).toBeChecked();
    await userEvent.type(screen.getByLabelText(/Describe photo 1/), 'Shaped dough');
    await userEvent.type(screen.getByLabelText('Caption (optional)'), '  Shape, then rest.  ');
    await userEvent.click(screen.getByRole('button', { name: 'Remove photo 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save photos' }));
    expect(onSave).toHaveBeenCalledWith({ photos: [{ src: 'https://x.test/a.jpg', alt: 'Shaped dough' }], caption: 'Shape, then rest.', shape: 'wide' });
  });

  it('crops a newly chosen photo before it is added', async () => {
    renderWithProviders(<PhotoBlockDialog uploadPhoto={async () => ''} onSave={() => {}} onClose={() => {}} />);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await userEvent.upload(input, new File(['x'], 'loaf.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('button', { name: 'Use this photo' })).toBeInTheDocument();
    expect(screen.getByText('Drag the photo to choose what shows.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Choose a photo' })).toBeInTheDocument();
  });
});

describe('Video block (BLOG-10)', () => {
  it('adds a YouTube video from a pasted link, and refuses other links', async () => {
    const onChange = vi.fn();
    renderWithProviders(<PostBodyEditor value="<p>Hi</p>" onChange={onChange} uploadPhoto={async () => ''} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Video' }));
    const link = await screen.findByLabelText('YouTube link');
    await userEvent.type(link, 'https://vimeo.com/1');
    await userEvent.click(screen.getByRole('button', { name: 'Add video' }));
    expect(screen.getByText(/Paste a YouTube video link/)).toBeInTheDocument();
    await userEvent.clear(link);
    await userEvent.type(link, 'https://youtu.be/dQw4w9WgXcQ');
    await userEvent.click(screen.getByRole('button', { name: 'Add video' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining('<div data-video="dQw4w9WgXcQ"></div>'));
  });

  it('keeps a saved video and drops one with a bad ID', () => {
    const editor = new Editor({ extensions: [StarterKit, VideoBlock], content: '<div data-video="dQw4w9WgXcQ"></div><div data-video="bad"></div>' });
    expect(editor.getHTML()).toBe('<div data-video="dQw4w9WgXcQ"></div>');
    editor.destroy();
  });
});
