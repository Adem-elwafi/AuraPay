const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_DIMENSION = 1024;
const DEFAULT_MAX_BYTES = 150 * 1024;
const QUALITY_STEPS = [0.82, 0.68, 0.54] as const;

export interface CompressReceiptOptions {
  maxDimension?: number;
  maxBytes?: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read image file."));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("Could not read image file."));
    };
    reader.readAsDataURL(file);
  });
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      reject(new Error("Image load timed out."));
    }, 3000);

    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("Image failed to decode."));
    };
    img.src = src;
  });
}

function encodeCanvas(canvas: HTMLCanvasElement, quality: number): string {
  try {
    const webp = canvas.toDataURL("image/webp", quality);
    if (webp.startsWith("data:image/webp")) return webp;
  } catch {
    // Fall back to JPEG below
  }
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Validates and compresses a receipt image in the browser using an offscreen canvas,
 * falling back cleanly to a FileReader data URL when canvas/Image decoding is unavailable.
 */
export async function compressReceiptImage(
  file: File,
  options: CompressReceiptOptions = {}
): Promise<string> {
  const mime = (file.type || "").toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    throw new Error("Unsupported image format. Please choose a JPEG, PNG, WebP, or GIF image.");
  }

  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error("Image file is too large (10 MB maximum).");
  }

  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const rawDataUrl = await readFileAsDataUrl(file);

  if (typeof document === "undefined" || typeof Image === "undefined") {
    return rawDataUrl;
  }

  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext?.("2d");
    if (!ctx) {
      return rawDataUrl;
    }

    const img = await loadImage(rawDataUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      return rawDataUrl;
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let compressed = "";
    for (const quality of QUALITY_STEPS) {
      const candidate = encodeCanvas(canvas, quality);
      if (!candidate.startsWith("data:image/")) {
        return rawDataUrl;
      }
      compressed = candidate;
      if (estimateDataUrlBytes(candidate) <= maxBytes) {
        return candidate;
      }
    }

    return compressed || rawDataUrl;
  } catch {
    return rawDataUrl;
  }
}
