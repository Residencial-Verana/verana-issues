/**
 * Blind signatures for ballots (RFC 9474, RSABSSA-SHA384-PSS-Randomized),
 * shared by the browser and the server. The library loads on demand so it
 * stays out of every other page.
 */

export const KEY_ALGORITHM = { name: "RSA-PSS", hash: "SHA-384" } as const;
export const SIGNATURE_BYTES = 256; // 2048-bit keys
export const TOKEN_BYTES = 64; // 32 random bytes from prepare() + a 32-byte random token

export async function blindSuite() {
  const { RSABSSA } = await import("@cloudflare/blindrsa-ts");
  return RSABSSA.SHA384.PSS.Randomized();
}

export const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/** Decodes base64, or returns null when the text is not base64 of the expected length. */
export function fromBase64(text: string, length?: number): Uint8Array<ArrayBuffer> | null {
  try {
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    return length === undefined || bytes.length === length ? bytes : null;
  } catch {
    return null;
  }
}

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The public key's fingerprint, as logged when the key was made: sha256 of its SPKI bytes. */
export const keyFingerprint = (spkiBase64: string) => sha256Hex(fromBase64(spkiBase64)!);

export const importPublicKey = (spkiBase64: string) =>
  crypto.subtle.importKey("spki", fromBase64(spkiBase64)!, KEY_ALGORITHM, true, ["verify"]);

export const groupHex = (hex: string, groups = 16) =>
  hex.toUpperCase().slice(0, groups * 4).match(/.{1,4}/g)?.join(" ") ?? "";
