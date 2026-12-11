/** Photos attached to a report: limits shared by the browser that prepares them and the server that checks them. */
export const MAX_PHOTOS = 3;
/** Longest side, in pixels, after the browser shrinks the photo. */
export const MAX_SIDE = 1920;
/** Per photo, after compression. Three of them plus the text stay under Vercel's 4.5 MB request limit. */
export const MAX_PHOTO_BYTES = 1_400_000;
/** WebP quality steps (libwebp, 0–100): the first one whose file fits MAX_PHOTO_BYTES is kept. */
export const PHOTO_QUALITIES = [82, 72, 62];

export type ReportPhoto = { path: string; width: number; height: number };

const ascii = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
const u24 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);

/** Width and height from a WebP file's header, or null if it is not a WebP image. */
export function webpSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 30 || ascii(bytes, 0) !== "RIFF" || ascii(bytes, 8) !== "WEBP") return null;
  switch (ascii(bytes, 12)) {
    case "VP8X": // extended: alpha, metadata or animation
      return { width: u24(bytes, 24) + 1, height: u24(bytes, 27) + 1 };
    case "VP8 ": // lossy: key frame start code, then 14-bit sizes
      if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
      return { width: (bytes[26] | (bytes[27] << 8)) & 0x3fff, height: (bytes[28] | (bytes[29] << 8)) & 0x3fff };
    case "VP8L": {
      // lossless: signature 0x2f, then width-1 and height-1 in 14 bits each
      if (bytes[20] !== 0x2f) return null;
      const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    default:
      return null;
  }
}
