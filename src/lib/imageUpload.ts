export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name);
}

function isHeicLikeFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  return (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    /\.(heic|heif)$/i.test(file.name)
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

function drawResizedToJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxEdge = 2200
): string {
  let width = Math.max(1, srcWidth);
  let height = Math.max(1, srcHeight);
  if (width > maxEdge || height > maxEdge) {
    if (width >= height) {
      height = Math.max(1, Math.round((height * maxEdge) / width));
      width = maxEdge;
    } else {
      width = Math.max(1, Math.round((width * maxEdge) / height));
      height = maxEdge;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas unavailable');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.9);
}

export async function compressUploadedImage(file: File): Promise<string> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      try {
        return drawResizedToJpeg(bitmap, bitmap.width, bitmap.height, 2200);
      } finally {
        bitmap.close();
      }
    } catch {
      // Fallback to FileReader + <img>
    }
  }

  const rawUrl = await readFileAsDataUrl(file);
  if (!rawUrl.startsWith('data:')) {
    throw new Error('Invalid image file');
  }

  try {
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          resolve(drawResizedToJpeg(img, w, h, 2200));
        } catch {
          reject(new Error('DECODE_FAILED'));
        }
      };
      img.onerror = () => reject(new Error('DECODE_FAILED'));
      img.src = rawUrl;
    });
  } catch (err) {
    if (isHeicLikeFile(file) && file.size <= 10 * 1024 * 1024) {
      const mime =
        /\.heif$/i.test(file.name) || file.type === 'image/heif'
          ? 'image/heif'
          : 'image/heic';
      if (rawUrl.startsWith('data:image/')) {
        return rawUrl;
      }
      const commaIdx = rawUrl.indexOf(',');
      if (commaIdx !== -1) {
        return `data:${mime};base64,${rawUrl.slice(commaIdx + 1)}`;
      }
    }
    throw err;
  }
}

export async function rotateImageDataUrl(
  dataUrl: string,
  degrees: 90 | 180 | 270
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const swap = degrees === 90 || degrees === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swap ? h : w;
      canvas.height = swap ? w : h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((degrees * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2);
      resolve(canvas.toDataURL('image/jpeg', 0.88));
    };
    img.onerror = () => reject(new Error('DECODE_FAILED'));
    img.src = dataUrl;
  });
}
