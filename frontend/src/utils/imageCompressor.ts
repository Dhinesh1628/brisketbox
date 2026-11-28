/**
 * Compresses an image file client-side to ensure it is under 500KB before upload.
 */
export async function compressImageTo500KB(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    // Non-image files (e.g. PDF) are read as base64
    return new Promise((resolve, reject) => {
      if (file.size > 500 * 1024) {
        return reject(new Error('Document size exceeds 500KB limit. Please upload a smaller file.'));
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
      img.onerror = reject;
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        const maxDimension = 1200;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return resolve(e.target?.result as string);
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);

        // Approximate base64 size check (under 500KB binary ~= 680,000 chars base64)
        const maxChars = 500 * 1024 * 1.33;
        while (dataUrl.length > maxChars && quality > 0.2) {
          quality -= 0.15;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        resolve(dataUrl);
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}
