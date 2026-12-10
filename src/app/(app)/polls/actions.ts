"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const MAX_COMMENTS = 5;

const CommentInput = z.object({
  pollId: z.guid(),
  body: z.string().trim().min(2, "Escriba su comentario.").max(1000, "El comentario es muy largo: use 1000 letras o menos."),
});

/** A house comments on the options while the poll is in its comments stage. Only the junta reads it. */
export async function addComment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await requireViewer();
  if (!viewer.house) return { error: "Solo las casas pueden comentar." };
  const parsed = CommentInput.safeParse({ pollId: formData.get("pollId"), body: formData.get("body") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revise el comentario." };
  const { pollId, body } = parsed.data;

  const supabase = await createClient();
  const { count } = await supabase
    .from("poll_comments")
    .select("id", { count: "exact", head: true })
    .eq("poll_id", pollId)
    .eq("house_id", viewer.house.id);
  if ((count ?? 0) >= MAX_COMMENTS) {
    return { error: `Su casa ya envió ${MAX_COMMENTS} comentarios en esta votación.` };
  }

  // RLS accepts it only while the poll is in comments.
  const { error } = await supabase.from("poll_comments").insert({ poll_id: pollId, house_id: viewer.house.id, body });
  if (error) return { error: "No se pudo enviar. Puede que la etapa de comentarios ya haya cerrado: recargue la página." };

  revalidatePath(`/polls/${pollId}`);
  return { message: "Comentario enviado. Lo leerá la junta." };
}
