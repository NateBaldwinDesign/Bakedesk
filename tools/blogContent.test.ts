import { describe, expect, it } from 'vitest';
import { imageSources, preparePostBody } from './blogContent';

const paragraph = (words: number) => `<p>${'Flour water salt. '.repeat(words)}</p>`;

describe('preparePostBody', () => {
  it('removes scripts, styles and pasted formatting, and keeps one h1 per page', () => {
    const html = preparePostBody(
      '<h1 style="color:red" class="x">Bread</h1><script>alert(1)</script><p onclick="x()">Hi <font color="red">there</font></p><iframe src="https://x.test"></iframe>',
    );
    expect(html).not.toMatch(/<h1|script|style=|class=|onclick|<font|iframe/);
    expect(html).toContain('<h2 id="bread">Bread</h2>');
  });

  it('gives each main heading its own link name for the table of contents (BLOG-08)', () => {
    const html = preparePostBody('<h2>Mix &amp; rest</h2><p>x</p><h2>Mix &amp; rest</h2><h2 id="evil">Bake</h2>');
    expect(html).toContain('<h2 id="mix-rest">Mix &amp; rest</h2>');
    expect(html).toContain('<h2 id="mix-rest-2">');
    expect(html).toContain('<h2 id="bake">Bake</h2>');
  });

  it('keeps the recipe card’s link name free, so Jump to recipe always lands on the card (BLOG-24)', () => {
    expect(preparePostBody('<h2>Recipe</h2>')).toContain('<h2 id="recipe-2">Recipe</h2>');
  });

  it('keeps a row of photos with its shape and caption (BLOG-09)', () => {
    const html = preparePostBody(
      '<figure data-photos="" data-count="2" data-shape="square" onclick="x()"><img src="https://x.test/a.jpg" alt="A"><img src="https://x.test/b.jpg" alt="B"><figcaption>Mix, then bake.</figcaption></figure>',
    );
    expect(html).toMatch(/<figure data-photos="" data-count="2" data-shape="square">/);
    expect(html).toContain('<figcaption>Mix, then bake.</figcaption>');
    expect(html).not.toContain('onclick');
  });

  it('turns a video placeholder into the privacy-enhanced YouTube player and drops anything else (BLOG-10)', () => {
    const html = preparePostBody(
      '<div data-video="dQw4w9WgXcQ"></div><div data-video="bad id!"></div><p data-video="dQw4w9WgXcQ">x</p><iframe src="https://evil.test"></iframe>',
    );
    expect(html).toContain('<div data-video-frame=""><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Video" loading="lazy"');
    expect(html.match(/<iframe/g)).toHaveLength(1);
    expect(html).not.toContain('evil');
    expect(html).not.toContain('bad id');
  });

  it('loads pictures lazily and keeps new-tab links from reaching back', () => {
    const html = preparePostBody('<p><img src="https://x.test/a.jpg" alt="Loaf"><a href="https://x.test" target="_blank">x</a></p>');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('rel="noopener"');
  });

  it('adds hidden ad spaces to a long post, with one at the end', () => {
    const html = preparePostBody(Array.from({ length: 12 }, () => paragraph(40)).join(''));
    const slots = html.match(/<aside data-ad-slot="\d" hidden="" aria-hidden="true"><\/aside>|<aside data-ad-slot="\d" hidden aria-hidden="true"><\/aside>/g) ?? [];
    expect(slots.length).toBeGreaterThan(1);
    expect(slots.length).toBeLessThanOrEqual(4);
    expect(html.trimEnd().endsWith('</aside>')).toBe(true);
  });

  it('adds no ad spaces to a short post', () => {
    expect(preparePostBody(paragraph(10))).not.toContain('data-ad-slot');
  });

  it('lists the photos in a post and points them at the site’s copies (BLOG-06)', () => {
    const html = '<p><img src="https://drive.test/a"><img src="https://x.test/b.jpg"></p>';
    expect(imageSources(html)).toEqual(['https://drive.test/a', 'https://x.test/b.jpg']);
    const prepared = preparePostBody(html, (src) => (src === 'https://drive.test/a' ? '/blog/photos/a.jpg' : ''));
    expect(prepared).toContain('src="/blog/photos/a.jpg"');
    expect(prepared).toContain('src="https://x.test/b.jpg"');
  });
});
