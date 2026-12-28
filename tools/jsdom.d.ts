/** The small part of jsdom the blog build uses (BLOG-03). jsdom ships no types and we add no package for them. */
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string);
    readonly window: Window & typeof globalThis;
  }
}
