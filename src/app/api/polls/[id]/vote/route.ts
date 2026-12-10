import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const VoteInput = z.object({
  optionId: z.guid(),
  receipt: z.string().regex(/^[A-HJ-NP-Z2-9]{2}-[A-HJ-NP-Z2-9]{4}$/),
});

export type VoteResult = { ok: true } | { error: "voted" | "closed" | "receipt_taken" | "invalid" | "failed" };

/**
 * Casts the house's vote. A Route Handler, not a Server Action, so the choice
 * never shows up in development logs of function arguments. Nothing here logs
 * the request. The receipt is made in the browser and only stored with the
 * ballot, never with the house.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/polls/[id]/vote">) {
  const reply = (body: VoteResult, status = 200) => NextResponse.json(body, { status });
  const viewer = await getViewer();
  if (!viewer?.house) return reply({ error: "invalid" }, 403);

  const { id } = await ctx.params;
  const input = VoteInput.safeParse(await request.json().catch(() => null));
  if (!z.guid().safeParse(id).success || !input.success) return reply({ error: "invalid" }, 400);

  const supabase = await createClient();
  await supabase.rpc("advance_polls");
  const { error } = await supabase.rpc("cast_ballot", {
    p_poll: id,
    p_option: input.data.optionId,
    p_receipt: input.data.receipt,
  });
  if (error) {
    if (error.code === "23505" && error.message.includes("receipt")) return reply({ error: "receipt_taken" }, 409);
    if (error.code === "23505") return reply({ error: "voted" }, 409);
    if (error.code === "P0001" && error.message.includes("not open")) return reply({ error: "closed" }, 409);
    if (error.code === "P0001") return reply({ error: "invalid" }, 400);
    return reply({ error: "failed" }, 500);
  }

  revalidatePath("/", "layout");
  return reply({ ok: true });
}
