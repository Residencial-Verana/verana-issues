import { createBrowserClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

/** Supabase client in the browser. Used only to listen for live updates. */
export function createClient() {
  return createBrowserClient(supabaseUrl(), supabasePublishableKey());
}
