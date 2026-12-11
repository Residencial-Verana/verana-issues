import { createBrowserClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseThroughApp, supabaseUrl } from "@/lib/env";

/** Supabase client in the browser: live updates and the log check. */
export function createClient() {
  if (!supabaseThroughApp()) return createBrowserClient(supabaseUrl(), supabasePublishableKey());
  // Through the app the URL's host changes, and with it the default cookie name: keep the server's.
  const name = `sb-${new URL(supabaseUrl()).hostname.split(".")[0]}-auth-token`;
  return createBrowserClient(window.location.origin, supabasePublishableKey(), { cookieOptions: { name } });
}
