"use server";

import { redirect } from "next/navigation";
import { parseAccessCode } from "@/lib/codes";
import { houseEmail } from "@/lib/houses";
import { createClient } from "@/lib/supabase/server";

export type SignInState = { error?: string };

export async function signInHouse(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = parseAccessCode(String(formData.get("code") ?? ""));
  if (!parsed) {
    return { error: "Ese código no está completo. Debe verse como E11-7KQ2-M9XD-4HPA." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: houseEmail(parsed.houseCode),
    password: parsed.password,
  });
  if (error) {
    return { error: "Ese código no es válido. Revise que esté bien escrito o pida uno nuevo a administración." };
  }
  redirect("/");
}

export async function signInStaff(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Escriba su correo y su contraseña." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "El correo o la contraseña no son correctos." };
  redirect("/roster");
}
