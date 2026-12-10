"use server";

import { redirect } from "next/navigation";
import { parseAccessCode, placeholderAccessCode } from "@/lib/codes";
import { houseEmail } from "@/lib/houses";
import { createClient } from "@/lib/supabase/server";

/** What was typed comes back with an error, so a typo does not mean typing all 16 characters again. */
export type SignInState = { error?: string; code?: string; email?: string };

export async function signInHouse(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const code = String(formData.get("code") ?? "").slice(0, 40);
  const fromQr = formData.get("via") === "qr";
  const parsed = parseAccessCode(code);
  if (!parsed) {
    return {
      code,
      error: fromQr
        ? "Este código QR no está completo. Escriba el código impreso en la tarjeta."
        : `Al código le faltan o le sobran letras. Tiene 4 grupos, como ${placeholderAccessCode()}.`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: houseEmail(parsed.houseCode),
    password: parsed.password,
  });
  if (error) {
    return {
      code,
      error: fromQr
        ? "Este código QR ya no sirve: probablemente administración le dio a su casa un código nuevo. Pida la tarjeta nueva en la oficina de administración."
        : "Ese código no es válido. Revise que esté bien escrito; si lo está, pida uno nuevo en la oficina de administración.",
    };
  }
  redirect("/");
}

export async function signInStaff(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { email, error: "Escriba su correo y su contraseña." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { email, error: "El correo o la contraseña no son correctos." };
  redirect("/roster");
}
