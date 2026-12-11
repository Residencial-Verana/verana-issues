"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { classifyReport } from "@/lib/ai";
import { requireViewer } from "@/lib/auth";
import { MAX_PHOTO_BYTES, MAX_PHOTOS, MAX_SIDE, webpSize, type ReportPhoto } from "@/lib/photos";
import { PHOTO_BUCKET, removeReportPhotos } from "@/lib/report-photos";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ReportState = {
  /** Changes on every successful send so the form can clear itself. */
  sentAt?: number;
  message?: string;
  error?: string;
  bodyError?: string;
};

const DAILY_LIMIT = 10;

const ReportInput = z.object({
  body: z
    .string()
    .trim()
    .min(10, "Escriba al menos 10 letras: qué pasa y dónde.")
    .max(2000, "El reporte es muy largo. Use 2000 letras o menos."),
  solution: z.string().trim().max(1000, "La solución es muy larga. Use 1000 letras o menos."),
  impact: z.enum(["bother", "home", "urgent"]),
  joinedIssueId: z.union([z.guid(), z.literal("")]),
});

export async function submitReport(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const viewer = await requireViewer();
  if (!viewer.house) return { error: "Solo las casas pueden enviar reportes." };

  const parsed = ReportInput.safeParse({
    body: formData.get("body") ?? "",
    solution: formData.get("solution") ?? "",
    impact: formData.get("impact") ?? "home",
    joinedIssueId: formData.get("joinedIssueId") ?? "",
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return issue?.path[0] === "body" ? { bodyError: issue.message } : { error: issue?.message ?? "Revise el reporte." };
  }
  const { body, solution, impact, joinedIssueId } = parsed.data;

  // The browser already shrank them to WebP; check it did, since anyone can post to this action.
  const files = formData.getAll("photos").filter((file): file is File => file instanceof File && file.size > 0);
  if (files.length > MAX_PHOTOS) return { error: `Adjunte ${MAX_PHOTOS} fotos o menos.` };
  const photos: { bytes: Uint8Array; width: number; height: number }[] = [];
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const size = file.size <= MAX_PHOTO_BYTES ? webpSize(bytes) : null;
    if (!size || size.width > MAX_SIDE || size.height > MAX_SIDE) {
      return { error: "Una de las fotos no llegó bien. Quítela, vuelva a agregarla y envíe de nuevo." };
    }
    photos.push({ bytes, ...size });
  }

  const supabase = await createClient();

  // Each report costs an AI call: cap what one house can send in a day.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("reports")
    .select("id", { count: "exact", head: true })
    .eq("house_id", viewer.house.id)
    .gte("created_at", since);
  if ((count ?? 0) >= DAILY_LIMIT) {
    return { error: `Su casa ya envió ${DAILY_LIMIT} reportes en las últimas 24 horas. Intente de nuevo mañana.` };
  }

  const { data: open } = await supabase
    .from("issues")
    .select("id, title, summary")
    .not("status", "in", "(resolved,confirmed)")
    .order("updated_at", { ascending: false })
    .limit(200);
  const openIssues = open ?? [];
  const joined = openIssues.find((issue) => issue.id === joinedIssueId);

  const ai = await classifyReport({ body, solution, openIssues, photos: photos.map((photo) => photo.bytes) });
  const issueId = joined?.id ?? ai?.issueId ?? null;

  const admin = createAdminClient();
  // Random names: the path says nothing about the house or the report.
  const stored: ReportPhoto[] = photos.map(({ width, height }) => ({
    path: `${crypto.randomUUID()}.webp`,
    width,
    height,
  }));
  const uploads = await Promise.all(
    photos.map(({ bytes }, index) =>
      admin.storage.from(PHOTO_BUCKET).upload(stored[index].path, bytes, { contentType: "image/webp" }),
    ),
  );
  if (uploads.some((upload) => upload.error)) {
    await removeReportPhotos(stored.filter((_, index) => !uploads[index].error).map((photo) => photo.path));
    return { error: "No se pudieron guardar las fotos. Intente de nuevo en un momento." };
  }

  const { data, error } = await admin.rpc("file_report", {
    p_house: viewer.house.id,
    p_body: ai?.body ?? body,
    p_solution: ai?.solution ?? solution,
    p_impact: impact,
    p_issue: issueId,
    p_new_title: issueId ? null : (ai?.title ?? null),
    p_new_summary: issueId ? null : (ai?.summary ?? null),
    p_category: ai?.category ?? null,
    p_in_tension: ai?.inTension ?? false,
    p_redacted: ai?.redacted ?? false,
    p_photos: stored,
  });
  if (error || !data) {
    await removeReportPhotos(stored.map((photo) => photo.path));
    return { error: "No se pudo enviar el reporte. Intente de nuevo en un momento." };
  }

  revalidatePath("/");
  const filed = data as { issue_id: string | null; title: string | null; houses: number };
  const parts = [
    issueId && filed.title
      ? `Su reporte se sumó a "${filed.title}". ${filed.houses === 1 ? "Por ahora solo lo reporta su casa." : `Ahora son ${filed.houses} casas.`}`
      : "Su reporte quedó registrado. Si otra casa reporta lo mismo, aparecerá en el ranking.",
  ];
  if (ai?.redacted) parts.push("Quitamos nombres y números de casas antes de guardarlo.");
  if (stored.length)
    parts.push(stored.length === 1 ? "La foto solo la ve la junta." : "Las fotos solo las ve la junta.");
  return { sentAt: Date.now(), message: parts.join(" ") };
}

/** "A mí también": the house backs an issue, or takes its support back. */
export async function setEndorsement(issueId: string, on: boolean): Promise<{ houses?: number; error?: string }> {
  const viewer = await requireViewer();
  if (!viewer.house) return { error: "Solo las casas pueden sumarse." };
  if (!z.guid().safeParse(issueId).success) return { error: "Problema no válido." };

  const supabase = await createClient();
  const { error } = on
    ? await supabase.from("endorsements").insert({ issue_id: issueId, house_id: viewer.house.id })
    : await supabase.from("endorsements").delete().eq("issue_id", issueId).eq("house_id", viewer.house.id);
  // 23505: the house had already joined. Same result for the house.
  if (error && error.code !== "23505") return { error: "No se pudo guardar. Intente de nuevo." };

  const { data: houses } = await supabase.rpc("issue_houses", { p_issue: issueId });
  revalidatePath("/");
  return { houses: (houses as number | null) ?? undefined };
}
