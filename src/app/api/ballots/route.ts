import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { pollKeyPair } from "@/lib/ballot-keys";
import { blindSuite, fromBase64, sha256Hex, SIGNATURE_BYTES, TOKEN_BYTES } from "@/lib/blind";
import { createAdminClient } from "@/lib/supabase/admin";

const BallotInput = z.object({
  pollId: z.guid(),
  token: z.string(),
  signature: z.string(),
  optionId: z.guid(),
  receipt: z.string().regex(/^[A-HJ-NP-Z2-9]{2}-[A-HJ-NP-Z2-9]{4}$/),
});

export type CastResult = { ok: true } | { error: "used" | "receipt_taken" | "closed" | "invalid" | "failed" };

/**
 * Step 2 of voting: the ballot itself. It knows no house. The browser sends
 * it without cookies, some seconds after step 1, to this route that the proxy
 * never touches (see src/proxy.ts). The signature proves a house took a
 * ballot; the token can be spent once. Nothing here logs the request.
 */
export async function POST(request: NextRequest) {
  const reply = (body: CastResult, status = 200) =>
    NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  const input = BallotInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return reply({ error: "invalid" }, 400);
  const { pollId, optionId, receipt } = input.data;
  const token = fromBase64(input.data.token, TOKEN_BYTES);
  const signature = fromBase64(input.data.signature, SIGNATURE_BYTES);
  if (!token || !signature) return reply({ error: "invalid" }, 400);

  const keys = await pollKeyPair(pollId);
  if (!keys) return reply({ error: "closed" }, 409);
  const valid = await (await blindSuite()).verify(keys.publicKey, signature, token).catch(() => false);
  if (!valid) return reply({ error: "invalid" }, 400);

  const { error } = await createAdminClient().rpc("cast_blind_ballot", {
    p_poll: pollId,
    p_token_hash: await sha256Hex(token),
    p_option: optionId,
    p_receipt: receipt,
  });
  if (error) {
    if (error.code === "23505" && error.message.includes("used_tokens")) return reply({ error: "used" }, 409);
    if (error.code === "23505") return reply({ error: "receipt_taken" }, 409);
    if (error.code === "P0001" && error.message.includes("not open")) return reply({ error: "closed" }, 409);
    if (error.code === "P0001") return reply({ error: "invalid" }, 400);
    return reply({ error: "failed" }, 500);
  }

  revalidatePath("/", "layout");
  return reply({ ok: true });
}
