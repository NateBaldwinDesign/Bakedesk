import { describe, expect, it } from 'vitest';
import { postPlainText, postSummary } from './postText';

describe('post summary from the writing (BLOG-17)', () => {
  it('takes out tags, photos with captions and videos, and joins the words with single spaces', () => {
    const html =
      '<h2>Day one</h2><p>Mix <strong>flour</strong>&nbsp;and\n\n water.</p>' +
      '<figure data-photos=""><img src="a.jpg" alt="Jar"><figcaption>My jar</figcaption></figure>' +
      '<div data-video-frame=""><iframe src="https://www.youtube-nocookie.com/embed/x"></iframe></div><ul><li>Wait</li><li>Feed</li></ul>';
    expect(postPlainText(html)).toBe('Day one Mix flour and water. Wait Feed');
  });

  it('turns entities into the characters they stand for, and leaves unknown ones alone', () => {
    expect(postPlainText('<p>Salt &amp; pepper &lt;3 it&rsquo;s &#8220;good&#x201D; &bogus;</p>')).toBe('Salt & pepper <3 it’s “good” &bogus;');
  });

  it('keeps short writing whole', () => {
    expect(postSummary('<p>Cold butter makes flaky crust.</p>')).toBe('Cold butter makes flaky crust.');
    expect(postSummary('')).toBe('');
  });

  it('cuts long writing at a word near 200 characters and ends it with an ellipsis', () => {
    const sentence = 'Sourdough starter needs flour, water, and patience every single day. ';
    const summary = postSummary(`<p>${sentence.repeat(6)}</p>`);
    expect(summary.length).toBeLessThanOrEqual(201);
    expect(summary.length).toBeGreaterThan(150);
    expect(summary.endsWith('…')).toBe(true);
    expect(summary).not.toMatch(/[ ,.]…$/);
    expect(sentence.repeat(6)).toContain(summary.slice(0, -1));
  });

  it('cuts one very long word at the limit rather than leaving nothing', () => {
    expect(postSummary(`<p>${'a'.repeat(300)}</p>`, 50)).toBe(`${'a'.repeat(50)}…`);
  });
});
