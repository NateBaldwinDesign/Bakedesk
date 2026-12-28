/**
 * The post's writing, with headings, lists, links and photos (BLOG-05, D-232). Tiptap loads only with this file,
 * so it stays out of every other page.
 */
import '@mantine/tiptap/styles.layer.css';
import { RichTextEditor, Link, getUploadImageExtension } from '@mantine/tiptap';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { Input } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { PhotoError, shrinkPhoto } from '../components/photo';
import { STATUS_COLOR } from '../theme/shopTheme';
import classes from './PostBodyEditor.module.css';

interface PostBodyEditorProps {
  value: string;
  onChange: (html: string) => void;
  /** Saves a photo and gives back its web address. */
  uploadPhoto: (image: string) => Promise<string>;
  error?: string;
}

const BODY_ID = 'post-body';
/** Mantine names the wrapper's label after the wrapper's id. */
const LABEL_ID = `${BODY_ID}-label`;

export default function PostBodyEditor({ value, onChange, uploadPhoto, error }: PostBodyEditorProps) {
  const onImageUpload = async (file: File) => ({ src: await uploadPhoto(await shrinkPhoto(file)), alt: '' });
  const onImageUploadError = (_file: File, problem: unknown) =>
    notifications.show({
      color: STATUS_COLOR.error,
      title: 'Couldn’t add the photo',
      message: problem instanceof PhotoError || problem instanceof Error ? problem.message : 'Try again.',
    });
  const editor = useEditor({
    // Starter kit's own link is swapped for Mantine's, which adds the link button's keyboard shortcut.
    extensions: [
      StarterKit.configure({ link: false, heading: { levels: [2, 3] } }),
      Link.configure({ openOnClick: false }),
      getUploadImageExtension(Image, { onImageUpload, onImageUploadError }),
    ],
    content: value,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: { attributes: { 'aria-labelledby': LABEL_ID, 'aria-multiline': 'true', role: 'textbox' } },
    onUpdate: ({ editor: changed }) => onChange(changed.getHTML()),
  });

  return (
    <Input.Wrapper
      label="Writing"
      labelElement="div"
      id={BODY_ID}
      description="Headings, lists, links and photos. Photos are saved in the Blog folder in your Drive."
      error={error}
    >
      <RichTextEditor editor={editor} onImageUpload={onImageUpload} onImageUploadError={onImageUploadError} className={classes.editor}>
        <RichTextEditor.Toolbar sticky stickyOffset="calc(var(--app-shell-header-offset, 0rem) + var(--bd-edit-header-height, 0rem))">
          <RichTextEditor.ControlsGroup>
            <RichTextEditor.Bold />
            <RichTextEditor.Italic />
          </RichTextEditor.ControlsGroup>
          <RichTextEditor.ControlsGroup>
            <RichTextEditor.H2 />
            <RichTextEditor.H3 />
          </RichTextEditor.ControlsGroup>
          <RichTextEditor.ControlsGroup>
            <RichTextEditor.BulletList />
            <RichTextEditor.OrderedList />
            <RichTextEditor.Blockquote />
          </RichTextEditor.ControlsGroup>
          <RichTextEditor.ControlsGroup>
            <RichTextEditor.Link />
            <RichTextEditor.Unlink />
            <RichTextEditor.ImageUpload accept="image/*" />
          </RichTextEditor.ControlsGroup>
          <RichTextEditor.ControlsGroup>
            <RichTextEditor.Undo />
            <RichTextEditor.Redo />
          </RichTextEditor.ControlsGroup>
        </RichTextEditor.Toolbar>
        <RichTextEditor.Content />
      </RichTextEditor>
    </Input.Wrapper>
  );
}
