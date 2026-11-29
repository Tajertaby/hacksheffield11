"use client";

// Shrinks pictures in the browser before they're uploaded to Ask AI (and saved with the chat):
// rotated upright, scaled down, metadata (EXIF, GPS) stripped, saved as whichever of PNG or JPEG
// is smaller. Screenshots of text and UI usually win as PNG, photos as JPEG.

/** Big enough to read slide and screenshot text; anything bigger only costs upload, storage and tokens. */
export const MAX_IMAGE_SIDE = 2000;
/** What we'll try to shrink: phone photos are often well over the 4 MB upload limit. */
export const MAX_IMAGE_INPUT_BYTES = 30 * 1024 * 1024;
/** Refuse "decompression bombs": small files that decode to enormous images. */
const MAX_PIXELS = 50_000_000;
const JPEG_QUALITY = 0.85;

/** Images we re-encode. GIFs are left alone so animations survive. */
export const isOptimisable = (file: Blob) => file.type.startsWith("image/") && file.type !== "image/gif";

const encode = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

const renamed = (name: string, type: string) =>
  `${name.replace(/\.[^.]*$/, "") || "image"}.${type === "image/png" ? "png" : "jpg"}`;

/**
 * A smaller copy of the image, under maxBytes. Throws a readable Error if it can't be opened,
 * is absurdly large, or can't be made small enough.
 */
export async function optimiseImage(file: File, maxBytes: number): Promise<File> {
  if (file.size > MAX_IMAGE_INPUT_BYTES) throw new Error(`"${file.name}" is too big. Try one under 30 MB.`);
  let bitmap: ImageBitmap;
  try {
    // "from-image" applies the EXIF rotation, so phone photos aren't sideways once it's stripped.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`"${file.name}" couldn't be opened. Try a PNG or JPEG.`);
  }
  const canvas = document.createElement("canvas");
  try {
    if (bitmap.width * bitmap.height > MAX_PIXELS) throw new Error(`"${file.name}" is too large to read.`);
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(`"${file.name}" couldn't be opened.`);
    ctx.fillStyle = "#fff"; // transparent areas would turn black as JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const [png, jpeg] = await Promise.all([encode(canvas, "image/png"), encode(canvas, "image/jpeg", JPEG_QUALITY)]);
    let best = [png, jpeg]
      .filter((b): b is Blob => !!b && (b.type === "image/png" || b.type === "image/jpeg"))
      .sort((a, b) => a.size - b.size)[0];
    for (const quality of [0.7, 0.55]) {
      if (best && best.size <= maxBytes) break;
      best = (await encode(canvas, "image/jpeg", quality)) ?? best;
    }
    if (!best || best.size > maxBytes) throw new Error(`"${file.name}" is too detailed to send. Try cropping it.`);
    return new File([best], renamed(file.name, best.type), { type: best.type, lastModified: Date.now() });
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0; // let the browser free the pixel buffer now
  }
}
