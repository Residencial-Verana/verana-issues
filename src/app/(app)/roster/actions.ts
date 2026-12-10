"use server";

import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { generateAccessCode } from "@/lib/codes";
import { siteUrl } from "@/lib/env";
import { houseEmail } from "@/lib/houses";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type IssuedCard = { houseCode: string; accessCode: string; qrDataUrl: string };
export type IssueResult = { card?: IssuedCard; error?: string };

/**
 * Issues a new access code for a house. The previous code stops working at
 * once. The code is returned only to be printed now; it is never stored in
 * plain text.
 */
export async function issueAccessCode(houseId: string): Promise<IssueResult> {
  await requireStaff();
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: house, error: houseError } = await supabase.from("houses").select("id, code").eq("id", houseId).single();
  if (houseError || !house) return { error: "No encontramos esa casa." };

  const accessCode = generateAccessCode(house.code);
  const email = houseEmail(house.code);

  const { data: account } = await supabase.from("house_accounts").select("user_id").eq("house_id", house.id).maybeSingle();

  let userId = account?.user_id as string | undefined;
  if (userId) {
    const { error } = await admin.auth.admin.updateUserById(userId, { password: accessCode });
    if (error) return { error: "No se pudo cambiar el código. Intente de nuevo." };
  } else {
    const created = await admin.auth.admin.createUser({ email, password: accessCode, email_confirm: true });
    if (created.error) {
      // The auth user may exist from an earlier attempt that failed halfway.
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const existing = list?.users.find((u) => u.email === email);
      if (!existing) return { error: "No se pudo crear el acceso de la casa. Intente de nuevo." };
      const { error } = await admin.auth.admin.updateUserById(existing.id, { password: accessCode });
      if (error) return { error: "No se pudo crear el acceso de la casa. Intente de nuevo." };
      userId = existing.id;
    } else {
      userId = created.data.user.id;
    }
  }

  // Through the staff session, so the audit log names "Administración".
  const { error: linkError } = await supabase
    .from("house_accounts")
    .upsert({ user_id: userId, house_id: house.id, code_issued_at: new Date().toISOString() }, { onConflict: "house_id" });
  if (linkError) return { error: "El código se creó pero no se pudo registrar. Intente de nuevo." };

  // Sign the house out everywhere so only the new code works.
  await admin.auth.admin.signOut(userId, "global").catch(() => undefined);

  const qrDataUrl = await QRCode.toDataURL(`${siteUrl()}/sign-in#c=${encodeURIComponent(accessCode)}`, {
    margin: 1,
    width: 360,
    errorCorrectionLevel: "M",
  });

  revalidatePath("/roster");
  return { card: { houseCode: house.code, accessCode, qrDataUrl } };
}

/** Adds or removes a house from the junta. The database logs it, with staff as the actor. */
export async function setBoardMember(houseId: string, member: boolean): Promise<{ error?: string }> {
  await requireStaff();
  const supabase = await createClient();
  const { error } = member
    ? await supabase.from("board_members").upsert({ house_id: houseId }, { onConflict: "house_id", ignoreDuplicates: true })
    : await supabase.from("board_members").delete().eq("house_id", houseId);
  if (error) return { error: "No se pudo guardar el cambio en la junta." };
  revalidatePath("/roster");
  revalidatePath("/log");
  return {};
}

export async function setVoter(houseId: string, voter: "owner" | "tenant"): Promise<{ error?: string }> {
  await requireStaff();
  if (voter !== "owner" && voter !== "tenant") return { error: "Valor no válido." };
  const supabase = await createClient();
  const { error } = await supabase.from("houses").update({ voter }).eq("id", houseId);
  if (error) return { error: "No se pudo guardar el cambio." };
  revalidatePath("/roster");
  return {};
}
