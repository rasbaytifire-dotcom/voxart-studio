/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const MAX_REFERENCE_IMAGE_DATA_URL_LEN = 180_000;
const REFERENCE_IMAGE_URI_REGEX =
  /^(data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+|https:\/\/.+|\/assets\/.+)$/;

export function isValidReferenceImageUri(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 10 &&
    value.length <= MAX_REFERENCE_IMAGE_DATA_URL_LEN &&
    REFERENCE_IMAGE_URI_REGEX.test(value)
  );
}

export interface CompressedReferenceImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
  byteEstimate: number;
}

/**
 * Resizes and compresses an uploaded reference image into a crisp JPEG data URL
 * strictly under Firestore document & security-rule limits (< 180 KB chars).
 */
export async function compressReferenceImageFile(file: File): Promise<CompressedReferenceImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Veuillez sélectionner un fichier image valide (JPG, PNG ou WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error("Impossible de lire le fichier image."));
    };
    reader.onerror = () => reject(new Error("Erreur lors de la lecture de l'image."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Format d'image non supporté par le navigateur."));
    el.src = rawDataUrl;
  });

  const srcW = img.naturalWidth || img.width || 640;
  const srcH = img.naturalHeight || img.height || 640;

  const attemptSizes = [640, 520, 420];
  const attemptQualities = [0.8, 0.7, 0.58, 0.45];

  for (const maxSide of attemptSizes) {
    const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
    const targetW = Math.max(64, Math.round(srcW * scale));
    const targetH = Math.max(64, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponible.');

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const q of attemptQualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      if (candidate.length <= 155_000) {
        const commaIdx = candidate.indexOf(',');
        const base64 = commaIdx >= 0 ? candidate.slice(commaIdx + 1) : '';
        return {
          dataUrl: candidate,
          base64,
          mimeType: 'image/jpeg',
          width: targetW,
          height: targetH,
          byteEstimate: Math.round((base64.length * 3) / 4),
        };
      }
    }
  }

  throw new Error("Image trop complexe après compression. Essayez une image plus légère.");
}
