/**
 * The Video block (BLOG-10): saved as `<div data-video="ID">`, which the build turns into YouTube's
 * privacy-enhanced player (D-235). The editor shows it as a labeled box, with no player inside the admin.
 */
import { Node } from '@tiptap/core';
import { isVideoId } from '../blog/video';

export const VIDEO_BLOCK = 'video';

export const VideoBlock = Node.create({
  name: VIDEO_BLOCK,
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      id: {
        default: '',
        parseHTML: (element) => {
          const id = element.getAttribute('data-video') ?? '';
          return isVideoId(id) ? id : '';
        },
        renderHTML: (attributes: { id: string }) => ({ 'data-video': attributes.id }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-video]', getAttrs: (element) => (isVideoId(element.getAttribute('data-video') ?? '') ? null : false) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', HTMLAttributes];
  },
});
