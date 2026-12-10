import "server-only";
import { createHash } from "node:crypto";
import { digestIssue } from "@/lib/ai";
import type { Digest } from "@/lib/digest";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * The AI digest of an issue, made again only when its reports changed. Call it
 * after checking the viewer is on the board. Null when the AI is off or fails.
 */
export async function getDigest(issue: { id: string; title: string }): Promise<Digest | null> {
  const supabase = await createClient();
  const [{ data: reports }, { data: cached }] = await Promise.all([
    supabase
      .from("reports")
      .select("id, body, proposed_solution, house_id")
      .eq("issue_id", issue.id)
      .order("created_at")
      .limit(300),
    supabase.from("issue_digests").select("reports_key, points, solutions").eq("issue_id", issue.id).maybeSingle(),
  ]);
  if (!reports?.length) return null;

  const key = createHash("sha256")
    .update(reports.map((r) => r.id).sort().join(","))
    .digest("hex");
  if (cached?.reports_key === key) return { points: cached.points, solutions: cached.solutions };

  const digest = await digestIssue({
    title: issue.title,
    reports: reports.map((r) => ({ body: r.body, solution: r.proposed_solution, houseId: r.house_id })),
  });
  if (digest) {
    // Written with the secret key: nobody can store their own text as the AI's.
    await createAdminClient()
      .from("issue_digests")
      .upsert({ issue_id: issue.id, reports_key: key, ...digest, created_at: new Date().toISOString() });
  }
  return digest;
}
