import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type SimilarIssue = { id: string; title: string; houses: number; joined: boolean };

/**
 * Open issues similar to the text a house is typing. A Route Handler, not a
 * Server Action: actions run one at a time and would queue behind each other
 * on every keystroke pause. POST so the text never lands in URL logs.
 */
export async function POST(request: NextRequest) {
  const { text } = (await request.json().catch(() => ({}))) as { text?: unknown };
  const query = typeof text === "string" ? text.slice(0, 500).trim() : "";
  if (query.length < 3) return NextResponse.json([]);

  // RLS and the function itself return nothing unless a house is signed in.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("similar_issues", { p_text: query });
  if (error) return NextResponse.json([], { status: 500 });
  return NextResponse.json((data ?? []) as SimilarIssue[]);
}
