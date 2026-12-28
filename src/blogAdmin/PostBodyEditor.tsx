/**
 * The post's writing, with headings, lists, links and photos (BLOG-05, D-232). Tiptap loads only with this file,
 * so it stays out of every other page.
 */
import "@mantine/tiptap/styles.layer.css";
import { RichTextEditor, Link, getUploadImageExtension } from "@mantine/tiptap";
import { useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { lazy, Suspense, useState } from "react";
import { Button, Group, Input, Modal, TextInput } from "@mantine/core";
import { IconBrandYoutube, IconPhotoPlus } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { PhotoError, shrinkPhoto } from "../components/photo";
import { STATUS_COLOR } from "../theme/shopTheme";
import classes from "./PostBodyEditor.module.css";
import { PHOTO_BLOCK, PhotoBlock, type PhotoBlockAttrs } from "./photoBlock";
import { VIDEO_BLOCK, VideoBlock } from "./videoBlock";
import { youtubeId } from "../blog/video";

const PhotoBlockDialog = lazy(() => import("./PhotoBlockDialog"));

interface PostBodyEditorProps {
  value: string;
  onChange: (html: string) => void;
  /** Saves a photo and gives back its web address. */
  uploadPhoto: (image: string) => Promise<string>;
  error?: string;
}

const BODY_ID = "post-body";
/** Mantine names the wrapper's label after the wrapper's id. */
const LABEL_ID = `${BODY_ID}-label`;

export default function PostBodyEditor({
  value,
  onChange,
  uploadPhoto,
  error,
}: PostBodyEditorProps) {
  const onImageUpload = async (file: File) => ({
    src: await uploadPhoto(await shrinkPhoto(file)),
    alt: "",
  });
  const onImageUploadError = (_file: File, problem: unknown) =>
    notifications.show({
      color: STATUS_COLOR.error,
      title: "Couldn’t add the photo",
      message:
        problem instanceof PhotoError || problem instanceof Error
          ? problem.message
          : "Try again.",
    });
  const editor = useEditor({
    // Starter kit's own link is swapped for Mantine's, which adds the link button's keyboard shortcut.
    extensions: [
      StarterKit.configure({ link: false, heading: { levels: [2, 3] } }),
      Link.configure({ openOnClick: false }),
      getUploadImageExtension(Image, { onImageUpload, onImageUploadError }),
      PhotoBlock,
      VideoBlock,
    ],
    content: value,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        "aria-labelledby": LABEL_ID,
        "aria-multiline": "true",
        role: "textbox",
      },
    },
    onUpdate: ({ editor: changed }) => onChange(changed.getHTML()),
  });

  // The Photos dialog: open with no block to add one, or with the selected block to change it (BLOG-09).
  const [photos, setPhotos] = useState<{ initial?: PhotoBlockAttrs } | null>(
    null,
  );
  const openPhotos = () => {
    if (!editor) return;
    setPhotos(
      editor.isActive(PHOTO_BLOCK)
        ? { initial: editor.getAttributes(PHOTO_BLOCK) as PhotoBlockAttrs }
        : {},
    );
  };
  const savePhotos = (block: PhotoBlockAttrs) => {
    if (editor) {
      const chain = editor.chain().focus();
      if (photos?.initial)
        chain.updateAttributes(PHOTO_BLOCK, { ...block }).run();
      else
        chain.insertContent({ type: PHOTO_BLOCK, attrs: { ...block } }).run();
    }
    setPhotos(null);
  };

  // The Video dialog: a YouTube link becomes a video block (BLOG-10).
  const [videoOpen, setVideoOpen] = useState(false);
  const [videoLink, setVideoLink] = useState("");
  const [videoError, setVideoError] = useState("");
  const closeVideo = () => {
    setVideoOpen(false);
    setVideoLink("");
    setVideoError("");
  };
  const addVideo = () => {
    const id = youtubeId(videoLink);
    if (!id) {
      setVideoError("Paste a YouTube video link, like https://youtu.be/…");
      return;
    }
    editor
      ?.chain()
      .focus()
      .insertContent({ type: VIDEO_BLOCK, attrs: { id } })
      .run();
    closeVideo();
  };

  return (
    <Input.Wrapper
      label="Writing"
      labelElement="div"
      id={BODY_ID}
      description="Headings, lists, links, photos and YouTube videos. To change a photo block, tap it, then the photos button. Photos are saved in the Blog folder in your Drive."
      error={error}
    >
      <RichTextEditor
        editor={editor}
        onImageUpload={onImageUpload}
        onImageUploadError={onImageUploadError}
        className={classes.editor}
      >
        <RichTextEditor.Toolbar
          sticky
          stickyOffset="calc(var(--app-shell-header-offset, 0rem) + var(--bd-edit-header-height, 0rem))"
        >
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
            <RichTextEditor.Control
              onClick={openPhotos}
              aria-label="Photos"
              title="Add or change photos"
            >
              <IconPhotoPlus size={16} stroke={1.5} aria-hidden />
            </RichTextEditor.Control>
            <RichTextEditor.Control
              onClick={() => setVideoOpen(true)}
              aria-label="Video"
              title="Add a YouTube video"
            >
              <IconBrandYoutube size={16} stroke={1.5} aria-hidden />
            </RichTextEditor.Control>
          </RichTextEditor.ControlsGroup>
          <RichTextEditor.ControlsGroup>
            <RichTextEditor.Undo />
            <RichTextEditor.Redo />
          </RichTextEditor.ControlsGroup>
        </RichTextEditor.Toolbar>
        <RichTextEditor.Content />
      </RichTextEditor>
      <Modal opened={videoOpen} onClose={closeVideo} title="Add a video">
        <TextInput
          label="YouTube link"
          description="Open the video on YouTube, tap Share, then Copy link, and paste it here."
          value={videoLink}
          onChange={(event) => {
            setVideoLink(event.currentTarget.value);
            setVideoError("");
          }}
          error={videoError || undefined}
          onKeyDown={(event) => {
            if (event.key === "Enter") addVideo();
          }}
          inputMode="url"
          autoComplete="off"
          data-autofocus
        />
        <Group justify="flex-end" mt="lg">
          <Button variant="default" onClick={closeVideo}>
            Cancel
          </Button>
          <Button onClick={addVideo}>Add video</Button>
        </Group>
      </Modal>
      {photos && (
        <Suspense fallback={null}>
          <PhotoBlockDialog
            initial={photos.initial}
            uploadPhoto={uploadPhoto}
            onSave={savePhotos}
            onClose={() => setPhotos(null)}
          />
        </Suspense>
      )}
    </Input.Wrapper>
  );
}
