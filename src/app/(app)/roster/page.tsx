import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { TOTAL_HOUSES, compareHouseCodes } from "@/lib/houses";
import { createClient } from "@/lib/supabase/server";
import { RosterTable, type RosterHouse } from "./roster-table";

export const metadata: Metadata = { title: "Padrón" };

export default async function RosterPage() {
  await requireStaff();
  const supabase = await createClient();
  const [{ data: houses }, { data: accounts }, { data: board }] = await Promise.all([
    supabase.from("houses").select("id, code, voter").eq("active", true),
    supabase.from("house_accounts").select("house_id, code_issued_at"),
    supabase.from("board_members").select("house_id"),
  ]);
  const boardIds = new Set((board ?? []).map((b) => b.house_id as string));

  const issued = new Map((accounts ?? []).map((a) => [a.house_id as string, a.code_issued_at as string]));
  const rows: RosterHouse[] = (houses ?? [])
    .map((h) => ({
      id: h.id as string,
      code: h.code as string,
      voter: h.voter as RosterHouse["voter"],
      codeIssuedAt: issued.get(h.id as string) ?? null,
      board: boardIds.has(h.id as string),
    }))
    .sort((a, b) => compareHouseCodes(a.code, b.code));
  const withCode = rows.filter((r) => r.codeIssuedAt).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <h1 className="font-display text-[36px] leading-[42px] font-semibold">Padrón</h1>
        <p className="mt-2 max-w-[640px] text-ink-muted">
          Las {TOTAL_HOUSES} casas con voto. Entregue a cada casa su tarjeta con código y anote quién vota: el propietario o su
          inquilino. Marque también qué casas forman la junta. Cada cambio queda en el{" "}
          <Link href="/log">registro público</Link>.
        </p>
        <p className="mt-3 font-bold">
          <span className="tabular-nums">
            {withCode} de {rows.length}
          </span>{" "}
          casas tienen código
        </p>
      </div>
      <RosterTable houses={rows} />
    </div>
  );
}
