/**
 * Where a post's ad spaces go (BLOG-03, D-227, D-230). Pure, so it is tested without a page: the build describes the
 * post's top-level blocks and this picks the gaps between them. A phone screen holds about 1,000 characters of text.
 */

/** One top-level block of a post: its tag (`p`, `h2`, `ul`, ...) and how many characters of text it holds. */
export interface PostBlock {
  tag: string;
  text: number;
}

export const AD_RULES = {
  /** At most this many spaces in one post, the end one included. */
  max: 4,
  /** The intro is done once this much text has been read. */
  intro: 400,
  /** About three phone screens of text between spaces. */
  gap: 3000,
  /** No space in the middle unless at least a phone screen of text still follows, so two never crowd the end. */
  tail: 1000,
  /** Shorter posts get no spaces at all; up to `introPost` only the one at the end. */
  endPost: 1000,
  introPost: 2000,
} as const;

const HEADING = /^h[1-6]$/;
const LIST = /^(ul|ol|dl)$/;

/** True when a space may follow block `index`: never right after a heading or right before a list (D-227). */
function canFollow(blocks: readonly PostBlock[], index: number): boolean {
  const block = blocks[index];
  const next = blocks[index + 1];
  return block !== undefined && !HEADING.test(block.tag) && !(next && LIST.test(next.tag));
}

/**
 * The block indexes an ad space goes after, in order: one after the intro, then one every ~3 phone screens, then one
 * at the end. Spaces only ever sit between top-level blocks, so never inside a list or its steps.
 */
export function adSlotPositions(blocks: readonly PostBlock[]): number[] {
  const total = blocks.reduce((sum, block) => sum + block.text, 0);
  if (total < AD_RULES.endPost || blocks.length === 0) return [];
  const last = blocks.length - 1;
  const positions: number[] = [];
  let read = 0;
  let sinceLast = 0;
  for (let index = 0; index < last && positions.length < AD_RULES.max - 1; index += 1) {
    const block = blocks[index]!;
    read += block.text;
    sinceLast += block.text;
    const wanted = positions.length === 0 ? total >= AD_RULES.introPost && read >= AD_RULES.intro : sinceLast >= AD_RULES.gap;
    if (wanted && total - read >= AD_RULES.tail && canFollow(blocks, index)) {
      positions.push(index);
      sinceLast = 0;
    }
  }
  positions.push(last);
  return positions;
}
