"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { requireBoard } from "@/lib/auth";
import { loadedWords } from "@/lib/neutrality";
import { createClient } from "@/lib/supabase/server";

const Id = z.guid();

/** Spanish message for an error raised by the board's SQL functions. */
function failure(error: { message: string } | null): ActionState {
  const message = error?.message ?? "";
  if (message.includes("poll")) return { error: "Ese problema ya tiene una votación: sus reportes ya no se pueden mover." };
  if (message.includes("title")) return { error: "Escriba un título de 3 a 140 letras para el problema nuevo." };
  if (message.includes("no reports")) return { error: "Marque al menos un reporte para moverlo." };
  return { error: "No se pudo hacer el cambio. Intente de nuevo." };
}

/** Selects an issue to work on, or takes it back to the ranking. Logged by the issues trigger. */
export async function setSelected(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireBoard();
  const id = Id.safeParse(formData.get("issueId"));
  if (!id.success) return { error: "Problema no válido." };
  const select = formData.get("selected") === "true";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("issues")
    .update({ status: select ? "selected" : "reported" })
    .eq("id", id.data)
    .in("status", select ? ["reported", "ranked"] : ["selected"])
    .select("id");
  if (error || !data?.length) return { error: "No se pudo cambiar el estado. Recargue la página." };

  revalidatePath("/", "layout");
  return { message: select ? "Problema seleccionado para resolverlo." : "El problema volvió al ranking." };
}

/** Moves every report and house of one issue into another, then opens the one that stays. */
export async function mergeIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireBoard();
  const from = Id.safeParse(formData.get("from"));
  const into = Id.safeParse(formData.get("into"));
  if (!from.success || !into.success) return { error: "Elija el problema con el que se une." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("merge_issues", { p_from: from.data, p_into: into.data });
  if (error) return failure(error);

  revalidatePath("/", "layout");
  redirect(`/board/issues/${into.data}`);
}

/** Splits reports off an issue, or places reports the AI left without one. */
export async function moveReports(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireBoard();
  const reports = z.array(Id).safeParse(formData.getAll("report"));
  if (!reports.success || reports.data.length === 0) return { error: "Marque al menos un reporte para moverlo." };
  const intoValue = formData.get("into");
  const into = intoValue === "new" ? null : Id.safeParse(intoValue).data;
  if (into === undefined) return { error: "Elija a qué problema van los reportes." };
  const title = into ? null : String(formData.get("title") ?? "").trim();

  const supabase = await createClient();
  const { data: target, error } = await supabase.rpc("move_reports", {
    p_reports: reports.data,
    p_into: into,
    p_new_title: title,
  });
  if (error || !target) return failure(error);

  revalidatePath("/", "layout");
  // The issue the reports came from may be gone if it was left empty.
  const from = Id.safeParse(formData.get("from"));
  if (from.success) {
    const { data: still } = await supabase.from("issues").select("id").eq("id", from.data).maybeSingle();
    if (!still) redirect(`/board/issues/${target}`);
  }
  const count = reports.data.length;
  return { message: `${count === 1 ? "Se movió 1 reporte" : `Se movieron ${count} reportes`}.` };
}

export type PollState = ActionState & { savedAt?: number };

const CHECKS = ["feasible", "distinct", "names", "neutral"] as const;

const PollInput = z.object({
  issueId: Id,
  intent: z.enum(["save", "publish", "edit"]),
  question: z.string().trim().min(5, "Escriba la pregunta (al menos 5 letras).").max(200, "La pregunta es muy larga: use 200 letras o menos."),
  options: z
    .array(
      z.object({
        title: z.string().trim().min(2, "Cada opción necesita un título.").max(160, "El título de una opción es muy largo: use 160 letras o menos."),
        detail: z.string().trim().max(400, "El detalle de una opción es muy largo: use 400 letras o menos."),
      }),
    )
    .max(4, "Use 4 opciones como máximo."),
  checks: z.array(z.enum(CHECKS)),
});

/** Saves the draft poll of a selected issue and, when asked, publishes it for comments. */
export async function savePoll(_prev: PollState, formData: FormData): Promise<PollState> {
  await requireBoard();
  const titles = formData.getAll("option_title").map(String);
  const details = formData.getAll("option_detail").map(String);
  const parsed = PollInput.safeParse({
    issueId: formData.get("issueId"),
    intent: formData.get("intent"),
    question: formData.get("question") ?? "",
    // A row left completely empty is not an option.
    options: titles
      .map((title, i) => ({ title, detail: details[i] ?? "" }))
      .filter((option) => option.title.trim() || option.detail.trim()),
    checks: formData.getAll("check"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revise la votación." };
  const { issueId, intent, question, options, checks } = parsed.data;

  if (intent !== "save") {
    if (options.length < 2) return { error: "La votación necesita al menos 2 opciones." };
    if (CHECKS.some((check) => !checks.includes(check))) return { error: "Marque la lista de revisión antes de publicar." };
    const loaded = loadedWords([question, ...options.flatMap((o) => [o.title, o.detail])].join("\n"));
    if (loaded.length) return { error: `Quite las palabras que inclinan el voto: ${loaded.join(", ")}.` };
  }

  const supabase = await createClient();

  if (intent === "edit") {
    const { data: live } = await supabase
      .from("polls")
      .select("id")
      .eq("issue_id", issueId)
      .eq("status", "comments")
      .maybeSingle();
    if (!live) return { error: "Las opciones ya quedaron fijas." };
    const { error } = await supabase.rpc("edit_published_poll", { p_poll: live.id, p_question: question, p_options: options });
    if (error) return { error: "No se pudieron guardar los cambios. Recargue la página e intente de nuevo." };
    revalidatePath("/", "layout");
    return { savedAt: Date.now(), message: "Cambios guardados. Quedaron en el registro público." };
  }

  const { data: issue } = await supabase.from("issues").select("status").eq("id", issueId).maybeSingle();
  if (issue?.status !== "selected") return { error: "Solo se preparan votaciones de problemas seleccionados." };

  const { data: existing } = await supabase
    .from("polls")
    .select("id, status")
    .eq("issue_id", issueId)
    .in("status", ["draft", "comments", "open"])
    .maybeSingle();
  if (existing && existing.status !== "draft") return { error: "Esta votación ya se publicó." };

  let pollId = existing?.id as string | undefined;
  if (pollId) {
    const { error } = await supabase.from("polls").update({ question }).eq("id", pollId);
    if (error) return { error: "No se pudo guardar. Intente de nuevo." };
  } else {
    const { data, error } = await supabase.from("polls").insert({ issue_id: issueId, question }).select("id").single();
    if (error || !data) return { error: "No se pudo guardar. Intente de nuevo." };
    pollId = data.id as string;
  }

  // A draft is private to the junta: its options are simply replaced.
  const { error: clearError } = await supabase.from("poll_options").delete().eq("poll_id", pollId);
  const { error: insertError } = options.length
    ? await supabase
        .from("poll_options")
        .insert(options.map((o, i) => ({ poll_id: pollId, position: i + 1, title: o.title, detail: o.detail })))
    : { error: null };
  if (clearError || insertError) return { error: "No se pudieron guardar las opciones. Intente de nuevo." };

  if (intent === "publish") {
    const { error } = await supabase.rpc("publish_poll", { p_poll: pollId });
    if (error) return { error: "No se pudo publicar. Revise que haya de 2 a 4 opciones e intente de nuevo." };
    revalidatePath("/", "layout");
    return { message: "Publicado para comentarios." };
  }
  revalidatePath(`/board/issues/${issueId}/poll`);
  return { savedAt: Date.now(), message: "Borrador guardado. Solo la junta lo ve." };
}
