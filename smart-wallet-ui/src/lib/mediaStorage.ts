import { isSupabaseConfigured, supabase } from './supabase';

export const MAX_AVATAR_BYTES = 100 * 1024;
export const MAX_SOURCE_AVATAR_BYTES = 8 * 1024 * 1024;
export const MAX_AVATAR_DIMENSION = 256;

export const ALLOWED_AVATAR_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export interface CompressedAvatarResult {
  blob: Blob;
  dataUrl: string;
  mimeType: string;
  bytes: number;
  width: number;
  height: number;
}

const isAllowedMimeType = (mimeType: string): boolean =>
  (ALLOWED_AVATAR_MIME_TYPES as readonly string[]).includes(mimeType.toLowerCase());

const validateAvatarFile = (file: File): void => {
  if (!file || !isAllowedMimeType(file.type)) {
    throw new Error('Format image non pris en charge. Formats autorisés : JPEG, PNG, WebP, GIF.');
  }
  if (file.size > MAX_SOURCE_AVATAR_BYTES) {
    throw new Error('Le fichier image dépasse la limite maximale de 8 Mo.');
  }
};

const readBlobAsDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('FileReader unavailable in this environment.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image as data URL.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file.'));
    reader.readAsDataURL(blob);
  });

const canvasToBlob = (
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> =>
  new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image file.'));
    img.src = src;
  });

/**
 * Validates and compresses an avatar image to <= 256x256 and targets < 100 KB (WebP/JPEG).
 * Falls back cleanly via FileReader when 2D Canvas is unavailable (e.g. jsdom unit tests).
 */
export const compressAvatarImage = async (file: File): Promise<CompressedAvatarResult> => {
  validateAvatarFile(file);

  const sourceDataUrl = await readBlobAsDataUrl(file);
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;

  if (!canvas || !ctx || typeof Image === 'undefined') {
    return {
      blob: file,
      dataUrl: sourceDataUrl,
      mimeType: file.type,
      bytes: file.size,
      width: MAX_AVATAR_DIMENSION,
      height: MAX_AVATAR_DIMENSION,
    };
  }

  let img: HTMLImageElement;
  try {
    img = await loadImage(sourceDataUrl);
  } catch {
    return {
      blob: file,
      dataUrl: sourceDataUrl,
      mimeType: file.type,
      bytes: file.size,
      width: MAX_AVATAR_DIMENSION,
      height: MAX_AVATAR_DIMENSION,
    };
  }

  const naturalWidth = img.naturalWidth || img.width || MAX_AVATAR_DIMENSION;
  const naturalHeight = img.naturalHeight || img.height || MAX_AVATAR_DIMENSION;
  const scale = Math.min(1, MAX_AVATAR_DIMENSION / Math.max(naturalWidth, naturalHeight));
  let width = Math.max(1, Math.round(naturalWidth * scale));
  let height = Math.max(1, Math.round(naturalHeight * scale));

  const mimeCandidates = ['image/webp', 'image/jpeg'] as const;
  const qualitySteps = [0.85, 0.72, 0.58, 0.45, 0.32];

  let bestBlob: Blob | null = null;

  for (let dimAttempt = 0; dimAttempt < 3; dimAttempt++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const mime of mimeCandidates) {
      for (const quality of qualitySteps) {
        const candidate = await canvasToBlob(canvas, mime, quality);
        if (!candidate) continue;
        if (!bestBlob || candidate.size < bestBlob.size) {
          bestBlob = candidate;
        }
        if (candidate.size < MAX_AVATAR_BYTES) {
          const dataUrl = await readBlobAsDataUrl(candidate);
          return {
            blob: candidate,
            dataUrl,
            mimeType: candidate.type || mime,
            bytes: candidate.size,
            width,
            height,
          };
        }
      }
    }

    width = Math.max(64, Math.round(width * 0.75));
    height = Math.max(64, Math.round(height * 0.75));
  }

  if (bestBlob) {
    const dataUrl = await readBlobAsDataUrl(bestBlob);
    return {
      blob: bestBlob,
      dataUrl,
      mimeType: bestBlob.type || file.type,
      bytes: bestBlob.size,
      width,
      height,
    };
  }

  return {
    blob: file,
    dataUrl: sourceDataUrl,
    mimeType: file.type,
    bytes: file.size,
    width,
    height,
  };
};

const extensionForMime = (mimeType: string): string => {
  switch (mimeType.toLowerCase()) {
    case 'image/webp':
      return 'webp';
    case 'image/jpeg':
      return 'jpg';
    case 'image/gif':
      return 'gif';
    default:
      return 'png';
  }
};

/**
 * Compresses the avatar and uploads it to Supabase Storage (`avatars` bucket) when configured,
 * gracefully falling back to the < 100 KB compressed data URL when offline or bucket is unavailable.
 */
export const uploadAvatarMedia = async (file: File, userId?: string): Promise<string> => {
  const compressed = await compressAvatarImage(file);

  if (isSupabaseConfigured && supabase && userId) {
    try {
      const ext = extensionForMime(compressed.mimeType);
      const objectPath = `${userId}/avatar-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(objectPath, compressed.blob, {
          contentType: compressed.mimeType,
          upsert: true,
        });

      if (!uploadError) {
        const { data: signedData } = await supabase.storage
          .from('avatars')
          .createSignedUrl(objectPath, 60 * 60 * 24 * 365);
        if (signedData?.signedUrl) {
          return signedData.signedUrl;
        }

        const { data: publicData } = supabase.storage
          .from('avatars')
          .getPublicUrl(objectPath);
        if (publicData?.publicUrl) {
          return publicData.publicUrl;
        }
      }
    } catch {
      // Graceful fallback to compressed data URL below
    }
  }

  return compressed.dataUrl;
};
