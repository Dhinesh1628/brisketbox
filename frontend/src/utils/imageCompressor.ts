/**
 * Compresses an image file client-side before upload. Phone photos are re-encoded as JPEG and
 * shrunk (quality first, then dimensions) until the base64 data URL is under `maxKB`, so several
 * documents still fit in one registration request.
 */
const DEFAULT_MAX_KB = 300;

export async function compressImageTo500KB(file: File, maxKB = DEFAULT_MAX_KB): Promise<string> {
  const maxChars = Math.round(maxKB * 1024 * 1.37); // base64 + data-URL overhead

  if (!file.type.startsWith('image/')) {
    // Non-image files (e.g. PDF) are read as base64 unchanged.
    return new Promise((resolve, reject) => {
      if (file.size * 1.37 > maxChars) {
        return reject(new Error(`This file is over ${maxKB} KB. Please upload a photo of the document instead.`));
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not read this image. Please take the photo again or choose a JPG/PNG.'));
      img.onload = () => {
        let maxDimension = 1280;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return reject(new Error('Image processing is not supported on this browser.'));
        }

        let dataUrl = '';
        for (let pass = 0; pass < 6; pass++) {
          const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          for (let quality = 0.8; quality >= 0.4; quality -= 0.1) {
            dataUrl = canvas.toDataURL('image/jpeg', quality);
            if (dataUrl.length <= maxChars) return resolve(dataUrl);
          }
          maxDimension = Math.round(maxDimension * 0.75);
        }
        resolve(dataUrl);
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}
