/**
 * Smaller copies of our own photos (made by scripts/make-image-sizes.js).
 * Any other address, such as a photo an admin uploaded, is used as it is.
 */
const LOCAL_PHOTO = /^\/images\/(?:products\/)?([\w-]+)\.webp$/;

const sized = (src: string, width: number) => src.replace(LOCAL_PHOTO, `/images/products/w${width}/$1.webp`);

/** For round shortcuts and thumbnails of about 60px. */
export const thumbOf = (src: string) => (LOCAL_PHOTO.test(src) ? sized(src, 160) : src);

/** For product tiles: the browser picks the size that suits the screen. */
export const tileSrcSet = (src: string) =>
  /^\/images\/products\/[\w-]+\.webp$/.test(src) ? `${sized(src, 400)} 400w, ${sized(src, 600)} 600w, ${src} 800w` : undefined;
