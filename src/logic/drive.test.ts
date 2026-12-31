import { describe, expect, it } from 'vitest';
import { directPhotoUrl, drivePhotoUrl, photoAtWidth, photoIdsIn } from './drive';

const ID = 'abcdefghijklmnopqrstuvwxyz012345';

describe('photoAtWidth', () => {
  it('asks Drive thumbnail links for a smaller size', () => {
    expect(photoAtWidth(drivePhotoUrl(ID, 'thumbnail'), 640)).toBe(`https://drive.google.com/thumbnail?id=${ID}&sz=w640`);
  });

  it('asks lh3 links for a smaller size', () => {
    expect(photoAtWidth(drivePhotoUrl(ID, 'lh3'), 200)).toBe(`https://lh3.googleusercontent.com/d/${ID}=w200`);
  });

  it('leaves other links and blanks alone', () => {
    expect(photoAtWidth('https://example.com/cake.jpg?sz=w1000', 640)).toBe('https://example.com/cake.jpg?sz=w1000');
    expect(photoAtWidth('', 640)).toBe('');
  });
});

describe('directPhotoUrl', () => {
  const ID = '1FSbextiDSjgTarxYXKS5hvfsuVl2BKLB';

  it('skips the Drive redirect so the page may read the picture (BRAND-02)', () => {
    expect(directPhotoUrl(drivePhotoUrl(ID, 'thumbnail'), 360)).toBe(`https://lh3.googleusercontent.com/d/${ID}=w360`);
    expect(directPhotoUrl(drivePhotoUrl(ID, 'lh3'), 360)).toBe(`https://lh3.googleusercontent.com/d/${ID}=w360`);
  });

  it('gives nothing for a link that isn’t a Drive photo', () => {
    expect(directPhotoUrl('https://example.com/logo.png', 360)).toBe('');
  });
});

describe('photoIdsIn', () => {
  it('finds each photo once, from either kind of link, and ignores other pictures (BLOG-BULK-01)', () => {
    const other = `${ID}xyz`;
    const html = `<img src="${drivePhotoUrl(ID, 'thumbnail')}"><img src="${drivePhotoUrl(other, 'lh3')}"><img src="${drivePhotoUrl(ID, 'lh3')}"><img src="https://example.com/d/${ID}">`;
    expect(photoIdsIn(html)).toEqual([ID, other]);
    expect(photoIdsIn('<p>No photos.</p>')).toEqual([]);
  });
});
