/**
 * The Photos block (BLOG-09): one photo with a caption, or a row of two or three for process steps. Stored in the
 * post as `<figure data-photos data-count data-shape>` with its photos and an optional `<figcaption>`, so the blog
 * shows it with no script, and the build cleans and copies its photos like any other (BLOG-06).
 */
import { Node } from '@tiptap/core';
import type { DOMOutputSpec } from '@tiptap/pm/model';

export const PHOTO_BLOCK = 'photos';
export const MAX_BLOCK_PHOTOS = 3;

export const PHOTO_SHAPES = ['original', 'square', 'wide', 'tall'] as const;
export type PhotoShape = (typeof PHOTO_SHAPES)[number];

/** Width over height for each shape; the original shape keeps each photo's own. */
export function shapeAspect(shape: PhotoShape): number | null {
  switch (shape) {
    case 'original':
      return null;
    case 'square':
      return 1;
    case 'wide':
      return 3 / 2;
    case 'tall':
      return 4 / 5;
  }
}

export interface BlockPhoto {
  src: string;
  alt: string;
}

export interface PhotoBlockAttrs {
  photos: BlockPhoto[];
  caption: string;
  shape: PhotoShape;
}

const isShape = (value: string | null): value is PhotoShape => PHOTO_SHAPES.some((shape) => shape === value);

/** Reads a saved block back from the post's HTML. */
export function readPhotoBlock(figure: HTMLElement): PhotoBlockAttrs {
  const photos = [...figure.querySelectorAll('img')]
    .map((image) => ({ src: image.getAttribute('src') ?? '', alt: image.getAttribute('alt') ?? '' }))
    .filter((photo) => photo.src !== '')
    .slice(0, MAX_BLOCK_PHOTOS);
  const shape = figure.getAttribute('data-shape');
  return { photos, caption: (figure.querySelector('figcaption')?.textContent ?? '').trim(), shape: isShape(shape) ? shape : 'original' };
}

type Spec = [string, Record<string, string>, ...unknown[]];

/** The block as it's saved in the post. */
export function photoBlockSpec({ photos, caption, shape }: PhotoBlockAttrs): Spec {
  const images: Spec[] = photos.map((photo) => ['img', { src: photo.src, alt: photo.alt }]);
  return [
    'figure',
    { 'data-photos': '', 'data-count': String(photos.length), 'data-shape': shape },
    ...images,
    ...(caption.trim() ? [['figcaption', {}, caption.trim()]] : []),
  ];
}

export const PhotoBlock = Node.create({
  name: PHOTO_BLOCK,
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      photos: { default: [], parseHTML: (element) => readPhotoBlock(element).photos, renderHTML: () => ({}) },
      caption: { default: '', parseHTML: (element) => readPhotoBlock(element).caption, renderHTML: () => ({}) },
      shape: { default: 'original', parseHTML: (element) => readPhotoBlock(element).shape, renderHTML: () => ({}) },
    };
  },
  parseHTML() {
    return [{ tag: 'figure[data-photos]' }];
  },
  renderHTML({ node }) {
    return photoBlockSpec(node.attrs as PhotoBlockAttrs) as DOMOutputSpec;
  },
});
