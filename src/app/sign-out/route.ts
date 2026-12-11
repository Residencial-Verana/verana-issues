import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // Relative on purpose: behind a tunnel or proxy the request's own URL names this server, not the address the
  // browser used. The browser resolves it against the page it is on.
  return new NextResponse(null, { status: 303, headers: { Location: "/sign-in" } });
}
