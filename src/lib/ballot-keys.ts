import "server-only";
import { blindSuite, fromBase64, KEY_ALGORITHM, sha256Hex, toBase64 } from "@/lib/blind";
import { createAdminClient } from "@/lib/supabase/admin";

type StoredKey = { public_key: string; private_key: string; fingerprint: string };

async function storedKey(pollId: string): Promise<StoredKey | null> {
  const { data, error } = await createAdminClient().rpc("poll_key", { p_poll: pollId }).maybeSingle<StoredKey>();
  if (error) throw error;
  return data;
}

/**
 * The poll's public key and its fingerprint. Made the first time the open vote
 * is shown; set_poll_key() keeps only the first one if two pages race, and
 * logs its fingerprint.
 */
export async function pollPublicKey(pollId: string): Promise<{ publicKey: string; fingerprint: string }> {
  const existing = await storedKey(pollId);
  if (existing) return { publicKey: existing.public_key, fingerprint: existing.fingerprint };

  const suite = await blindSuite();
  const pair = await suite.generateKey({ publicExponent: Uint8Array.from([1, 0, 1]), modulusLength: 2048 });
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const { data, error } = await createAdminClient()
    .rpc("set_poll_key", {
      p_poll: pollId,
      p_public: toBase64(spki),
      p_private: toBase64(pkcs8),
      p_fingerprint: await sha256Hex(spki),
    })
    .single<{ public_key: string; fingerprint: string }>();
  if (error) throw error;
  return { publicKey: data.public_key, fingerprint: data.fingerprint };
}

/** Both halves as CryptoKeys, or null when the poll has no key yet. */
export async function pollKeyPair(pollId: string): Promise<{ publicKey: CryptoKey; privateKey: CryptoKey } | null> {
  const stored = await storedKey(pollId);
  if (!stored) return null;
  const [publicKey, privateKey] = await Promise.all([
    crypto.subtle.importKey("spki", fromBase64(stored.public_key)!, KEY_ALGORITHM, true, ["verify"]),
    crypto.subtle.importKey("pkcs8", fromBase64(stored.private_key)!, KEY_ALGORITHM, true, ["sign"]),
  ]);
  return { publicKey, privateKey };
}
