import { normalizeHouseCode } from "./houses";

// Characters that cannot be confused when read aloud or typed: no 0/O, 1/I/L.
export const SAFE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomChars(length: number): string {
  const out: string[] = [];
  const limit = 256 - (256 % SAFE_ALPHABET.length); // reject bytes that would bias the result
  while (out.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const byte of bytes) {
      if (byte < limit && out.length < length) out.push(SAFE_ALPHABET[byte % SAFE_ALPHABET.length]);
    }
  }
  return out.join("");
}

/**
 * A house access code, printed on the card the house receives:
 * "E11-7KQ2-M9XD-4HPA". The prefix names the house; the rest is the secret.
 */
export function generateAccessCode(houseCode: string): string {
  const house = normalizeHouseCode(houseCode);
  if (!house) throw new Error(`Unknown house: ${houseCode}`);
  return [house.replace("-", ""), randomChars(4), randomChars(4), randomChars(4)].join("-");
}

const ACCESS_CODE = new RegExp(`^([A-G])(\\d{1,2})([${SAFE_ALPHABET}]{4})([${SAFE_ALPHABET}]{4})([${SAFE_ALPHABET}]{4})$`);

/** Accepts the code as printed, in any case, with or without dashes and spaces. */
export function parseAccessCode(input: string): { houseCode: string; password: string } | null {
  const compact = input.toUpperCase().replace(/[\s-]+/g, "");
  const match = ACCESS_CODE.exec(compact);
  if (!match) return null;
  const houseCode = normalizeHouseCode(`${match[1]}-${match[2]}`);
  if (!houseCode) return null;
  const password = [`${match[1]}${Number(match[2])}`, match[3], match[4], match[5]].join("-");
  return { houseCode, password };
}

/** A vote receipt such as "K7-M2QX". It never says which house it belongs to. */
export function generateReceipt(): string {
  return `${randomChars(2)}-${randomChars(4)}`;
}
