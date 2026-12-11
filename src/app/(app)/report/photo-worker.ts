// Shrinks one photo off the main thread with Squoosh's own codecs (libwebp and its Lanczos resize, as WASM),
// so every browser gives the same result: Safari's canvas cannot encode WebP.
// Redrawing the pixels leaves the file's metadata behind: no GPS location, no camera data.
import resize from "@jsquash/resize";
import encode from "@jsquash/webp/encode";
import { MAX_PHOTO_BYTES, MAX_SIDE, PHOTO_QUALITIES } from "@/lib/photos";

export type PhotoRequest = { id: number; file: Blob };
export type PhotoResponse =
  | { id: number; ok: true; webp: ArrayBuffer; width: number; height: number }
  | { id: number; ok: false; reason: "unreadable" | "too-big" };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<PhotoRequest>) => void;
  postMessage: (message: PhotoResponse, transfer?: Transferable[]) => void;
};

/** iOS refuses canvases above 16.7 million pixels: decode at most at twice the target size. */
const DECODE_SIDE = MAX_SIDE * 2;

const fit = (width: number, height: number, side: number) => {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

scope.onmessage = async ({ data: { id, file } }) => {
  let bitmap: ImageBitmap;
  try {
    // Applies the EXIF rotation, so phone photos come out upright.
    bitmap = await createImageBitmap(file);
  } catch {
    scope.postMessage({ id, ok: false, reason: "unreadable" });
    return;
  }
  try {
    const decoded = fit(bitmap.width, bitmap.height, DECODE_SIDE);
    const canvas = new OffscreenCanvas(decoded.width, decoded.height);
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, decoded.width, decoded.height);
    let pixels = context.getImageData(0, 0, decoded.width, decoded.height);

    const target = fit(bitmap.width, bitmap.height, MAX_SIDE);
    if (target.width !== decoded.width) pixels = await resize(pixels, { ...target, method: "lanczos3" });

    for (const quality of PHOTO_QUALITIES) {
      const webp = await encode(pixels, { quality });
      if (webp.byteLength <= MAX_PHOTO_BYTES) {
        scope.postMessage({ id, ok: true, webp, ...target }, [webp]);
        return;
      }
    }
    scope.postMessage({ id, ok: false, reason: "too-big" });
  } catch {
    scope.postMessage({ id, ok: false, reason: "unreadable" });
  } finally {
    bitmap.close();
  }
};
