import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { pollKeyPair } from "@/lib/ballot-keys";
import { blindSuite, fromBase64, SIGNATURE_BYTES, toBase64 } from "@/lib/blind";
import { createClient } from "@/lib/supabase/server";

export type TakeBallotResult = { blindSignature: string } | { error: "voted" | "closed" | "invalid" | "failed" };

/**
 * Step 1 of voting, with the house's session: record that the house voted and
 * blind-sign a token the server cannot see. The option is not sent here.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/polls/[id]/ballot">) {
  const reply = (body: TakeBallotResult, status = 200) =>
    NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  const viewer = await getViewer();
  if (!viewer?.house) return reply({ error: "invalid" }, 403);

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { blindedMsg?: unknown } | null;
  const blinded = typeof body?.blindedMsg === "string" ? fromBase64(body.blindedMsg, SIGNATURE_BYTES) : null;
  if (!z.guid().safeParse(id).success || !blinded) return reply({ error: "invalid" }, 400);

  const supabase = await createClient();
  await supabase.rpc("advance_polls");
  const keys = await pollKeyPair(id);
  if (!keys) return reply({ error: "closed" }, 409);

  // Sign first: the signature is only handed over if the house had not voted.
  const blindSignature = await (await blindSuite()).blindSign(keys.privateKey, blinded);
  const { error } = await supabase.rpc("take_ballot", { p_poll: id });
  if (error) {
    if (error.code === "23505") return reply({ error: "voted" }, 409);
    if (error.code === "P0001") return reply({ error: "closed" }, 409);
    return reply({ error: "failed" }, 500);
  }

  revalidatePath("/", "layout");
  return reply({ blindSignature: toBase64(blindSignature) });
}
