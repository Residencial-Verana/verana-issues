import "server-only";
import { supabaseThroughApp, supabaseUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ReportPhoto } from "@/lib/photos";

export const PHOTO_BUCKET = "report-photos";

/**
 * Short-lived links to the photos of reports the caller already read through RLS
 * (so only the reporting house and the junta ever get one). The bucket itself has no policies.
 */
export async function signReportPhotos(reports: { photos: ReportPhoto[] }[]): Promise<Map<string, string>> {
  const paths = reports.flatMap((report) => report.photos.map((photo) => photo.path));
  if (paths.length === 0) return new Map();
  const { data } = await createAdminClient()
    .storage.from(PHOTO_BUCKET)
    .createSignedUrls(paths, 60 * 60);
  const link = (url: string) => (supabaseThroughApp() ? url.replace(supabaseUrl(), "") : url);
  return new Map(
    (data ?? []).flatMap((item) => (item.path && item.signedUrl ? [[item.path, link(item.signedUrl)]] : [])),
  );
}

/** Removes photos uploaded for a report that was then not filed. */
export async function removeReportPhotos(paths: string[]) {
  if (paths.length) await createAdminClient().storage.from(PHOTO_BUCKET).remove(paths);
}
