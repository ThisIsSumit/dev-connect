import { describe, expect, it } from 'vitest';

import { checkPostImageUrl } from '../src/lib/post-images.js';

const cloud = 'demo-cloud';
const name = '0123456789abcdef01234567';
const url = (path: string, origin = 'https://res.cloudinary.com', cloudName = cloud) =>
  `${origin}/${cloudName}/image/upload/${path}`;

describe('checkPostImageUrl', () => {
  it('accepts the uploader’s own upload, with or without a version', () => {
    expect(checkPostImageUrl(url(`v1734512345/posts/fb-alex/${name}.jpg`), 'fb-alex', cloud)).toBe(
      'ok',
    );
    expect(checkPostImageUrl(url(`posts/fb-alex/${name}.webp`), 'fb-alex', cloud)).toBe('ok');
  });

  it.each([
    ['someone else’s folder', url(`v1/posts/fb-mara/${name}.jpg`)],
    ['a sub-folder', url(`v1/posts/fb-alex/x/${name}.jpg`)],
    ['a path trick', url(`v1/posts/fb-alex/../fb-mara/${name}.jpg`)],
    ['the folder itself', url('v1/posts/fb-alex/')],
    ['a name the API never hands out', url('v1/posts/fb-alex/mine.jpg')],
    ['another format', url(`v1/posts/fb-alex/${name}.svg`)],
    ['a transformation', url(`w_9000,e_pixelate/v1/posts/fb-alex/${name}.jpg`)],
    ['another account', url(`v1/posts/fb-alex/${name}.jpg`, undefined, 'other-cloud')],
    ['another site', url(`v1/posts/fb-alex/${name}.jpg`, 'https://evil.example')],
    ['plain http', url(`v1/posts/fb-alex/${name}.jpg`, 'http://res.cloudinary.com')],
    ['a query string', `${url(`v1/posts/fb-alex/${name}.jpg`)}?x=1`],
    ['a video', url(`v1/posts/fb-alex/${name}.jpg`).replace('/image/', '/video/')],
    ['not a URL', 'nope'],
  ])('refuses %s', (_label, value) => {
    expect(checkPostImageUrl(value, 'fb-alex', cloud)).toBe('not-allowed');
  });

  it('says when Cloudinary isn’t configured', () => {
    expect(checkPostImageUrl(url(`posts/fb-alex/${name}.jpg`), 'fb-alex', '')).toBe(
      'not-configured',
    );
  });
});
