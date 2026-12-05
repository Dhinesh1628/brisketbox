// Makes the smaller copies of the product photos that phones download instead of the 800px originals.
// Run after adding or replacing a photo in frontend/public/images/products:  node scripts/make-image-sizes.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const images = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'frontend', 'public', 'images');
const products = path.join(images, 'products');
const sources = fs.readdirSync(products).filter(f => f.endsWith('.webp')).map(f => path.join(products, f));

for (const width of [160, 400, 600]) {
  const out = path.join(products, `w${width}`);
  fs.mkdirSync(out, { recursive: true });
  for (const source of [...sources, path.join(images, 'hero_banner_meat.webp')]) {
    await sharp(source).resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(out, path.basename(source)));
  }
}
console.log(`Made 3 sizes for ${sources.length + 1} photos.`);
