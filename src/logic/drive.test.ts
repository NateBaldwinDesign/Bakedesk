import { describe, expect, it } from 'vitest';
import { drivePhotoUrl, photoAtWidth } from './drive';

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
