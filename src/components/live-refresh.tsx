"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/browser";

/**
 * Refreshes the page when the database announces a change on `topic`. The
 * message carries nothing: the new data comes from the server, through RLS.
 */
export function LiveRefresh({ topic }: { topic: "ranking" | "polls" }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel(topic)
      .on("broadcast", { event: "changed" }, () => {
        // Several changes in a row (a merge, a busy minute) become one refresh.
        clearTimeout(timer);
        timer = setTimeout(() => router.refresh(), 800);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [router, topic]);
  return null;
}
