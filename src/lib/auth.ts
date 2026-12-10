import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Viewer = {
  userId: string;
  house: { id: string; code: string } | null;
  isBoard: boolean;
  isStaff: boolean;
};

/** The signed-in house or staff user, or null. Read once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const [{ data: account }, { data: staff }] = await Promise.all([
    supabase.from("house_accounts").select("house_id, houses(code)").eq("user_id", userId).maybeSingle(),
    supabase.from("staff_users").select("user_id").eq("user_id", userId).maybeSingle(),
  ]);

  const houses = account?.houses as { code: string } | { code: string }[] | null | undefined;
  const code = Array.isArray(houses) ? houses[0]?.code : houses?.code;
  const house = account && code ? { id: account.house_id as string, code } : null;

  let isBoard = false;
  if (house) {
    const { data } = await supabase.from("board_members").select("house_id").eq("house_id", house.id).maybeSingle();
    isBoard = Boolean(data);
  }

  return { userId, house, isBoard, isStaff: Boolean(staff) };
});

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  return viewer;
}

export async function requireStaff(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!viewer.isStaff) redirect("/");
  return viewer;
}

export async function requireBoard(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!viewer.isBoard) redirect("/");
  return viewer;
}
