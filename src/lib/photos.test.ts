import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { webpSize } from "./photos";

const image = (width: number, height: number, channels: 3 | 4) =>
  sharp({ create: { width, height, channels, background: { r: 200, g: 120, b: 40, alpha: 0.5 } } });

describe("webpSize", () => {
  it("reads lossy, lossless and extended WebP headers", async () => {
    const lossy = await image(1920, 1440, 3).webp({ quality: 82 }).toBuffer();
    const lossless = await image(641, 37, 3).webp({ lossless: true }).toBuffer();
    const alpha = await image(1080, 1920, 4).webp({ quality: 82 }).toBuffer();
    expect(webpSize(lossy)).toEqual({ width: 1920, height: 1440 });
    expect(webpSize(lossless)).toEqual({ width: 641, height: 37 });
    expect(webpSize(alpha)).toEqual({ width: 1080, height: 1920 });
  });

  it("refuses anything else", async () => {
    expect(webpSize(await image(10, 10, 3).png().toBuffer())).toBeNull();
    expect(webpSize(new TextEncoder().encode("RIFF....WEBPVP8 <script>alert(1)</script>"))).toBeNull();
    expect(webpSize(new Uint8Array(4))).toBeNull();
  });
});
