import { describe, expect, it } from "vitest";
import {
  blindSuite,
  fromBase64,
  importPublicKey,
  keyFingerprint,
  sha256Hex,
  SIGNATURE_BYTES,
  toBase64,
  TOKEN_BYTES,
} from "./blind";

describe("blind ballots", () => {
  it("signs a token the server never sees, and the signature verifies only for that token", async () => {
    const suite = await blindSuite();
    const pair = await suite.generateKey({ publicExponent: Uint8Array.from([1, 0, 1]), modulusLength: 2048 });
    const spki = toBase64(new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey)));
    const publicKey = await importPublicKey(spki);

    // Browser: a random token, blinded.
    const token = suite.prepare(crypto.getRandomValues(new Uint8Array(32)));
    const { blindedMsg, inv } = await suite.blind(publicKey, token);
    expect(token).toHaveLength(TOKEN_BYTES);
    expect(blindedMsg).toHaveLength(SIGNATURE_BYTES);
    expect(toBase64(blindedMsg)).not.toContain(toBase64(token));

    // Server signs the blinded message; the browser unblinds.
    const blindSignature = await suite.blindSign(pair.privateKey, fromBase64(toBase64(blindedMsg), SIGNATURE_BYTES)!);
    const signature = await suite.finalize(publicKey, token, blindSignature, inv);
    expect(signature).not.toEqual(blindSignature);

    // Ballot route: what it receives verifies, a different token does not.
    expect(await suite.verify(publicKey, signature, fromBase64(toBase64(token), TOKEN_BYTES)!)).toBe(true);
    const other = suite.prepare(crypto.getRandomValues(new Uint8Array(32)));
    expect(await suite.verify(publicKey, signature, other)).toBe(false);

    expect(await keyFingerprint(spki)).toBe(await sha256Hex(fromBase64(spki)!));
  });

  it("rejects base64 of the wrong length or that is not base64", () => {
    expect(fromBase64(toBase64(new Uint8Array(10)), SIGNATURE_BYTES)).toBeNull();
    expect(fromBase64("%%%")).toBeNull();
  });
});
