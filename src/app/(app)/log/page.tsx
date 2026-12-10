import type { Metadata } from "next";
import Link from "next/link";
import { HouseTag } from "@/components/house-tag";
import { describeEvent } from "@/lib/audit";
import { requireViewer } from "@/lib/auth";
import { formatWhen } from "@/lib/dates";
import { compareHouseCodes } from "@/lib/houses";
import { createClient } from "@/lib/supabase/server";
import { ChainCheckButton } from "./chain-check";
import { LogCheckIntro, LogIntro } from "../intros";

export const metadata: Metadata = { title: "Registro público" };

const PAGE = 50;

type Entry = { id: number; at: string; actor: string; action: string; details: Record<string, unknown>; hash: string };

export default async function LogPage({ searchParams }: PageProps<"/log">) {
  const viewer = await requireViewer();
  const before = Number((await searchParams).before);
  const supabase = await createClient();
  let query = supabase
    .from("audit_log")
    .select("id, at, actor, action, details, hash")
    .order("id", { ascending: false });
  if (Number.isSafeInteger(before) && before > 0) query = query.lt("id", before);
  const [{ data, error }, { data: board }] = await Promise.all([
    query.limit(PAGE),
    supabase.from("board_members").select("houses(code)").returns<{ houses: { code: string } }[]>(),
  ]);
  const junta = (board ?? []).map((b) => b.houses.code).sort(compareHouseCodes);
  const entries = (data ?? []) as Entry[];
  const oldest = entries.at(-1)?.id;

  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <LogIntro />

        <section
          aria-labelledby="junta"
          className="flex flex-col gap-2 rounded-md border border-line bg-surface px-5 py-4"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 id="junta" className="text-[17px] leading-6 font-bold">
              La junta hoy
            </h2>
            {junta.length ? (
              <ul className="flex flex-wrap gap-2">
                {junta.map((code) => (
                  <li key={code}>
                    <HouseTag code={code} />
                  </li>
                ))}
              </ul>
            ) : (
              <p>Ninguna casa.</p>
            )}
          </div>
          <p className="text-[14px] leading-5 text-ink-muted">
            Solo estas casas ven qué casa hizo cada reporte. Las marca administración, y cada cambio queda como una
            entrada de este registro.
          </p>
        </section>

        {error ? (
          <p role="alert" className="rounded-md bg-danger-tint px-5 py-4 text-danger">
            No se pudo cargar el registro. Recargue la página: el registro no se borró.
          </p>
        ) : entries.length ? (
          <ol className="flex flex-col border-t border-line">
            {entries.map((entry) => {
              const d = entry.details;
              const pollId = typeof d.poll_id === "string" ? d.poll_id : null;
              const issueId = typeof d.issue_id === "string" ? d.issue_id : null;
              return (
                <li key={entry.id} className="flex flex-col gap-2 border-b border-line py-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] leading-5 text-ink-muted">
                    {entry.actor.startsWith("Casa ") ? (
                      <HouseTag code={entry.actor.slice(5)} />
                    ) : (
                      <span className="rounded-sm bg-sunken px-2.5 py-1 text-[15px] leading-5 font-bold text-ink">
                        {entry.actor}
                      </span>
                    )}
                    <span>{formatWhen(entry.at)}</span>
                    <span className="font-mono">#{entry.id}</span>
                  </div>
                  <p>{describeEvent(entry.action, d)}</p>
                  {entry.action === "poll.closed" || entry.action === "poll.key_created" ? (
                    <p className="font-mono text-[14px] leading-5 [overflow-wrap:anywhere]">
                      <span className="font-sans text-ink-muted">
                        {entry.action === "poll.closed" ? "Huella del cierre: " : "Huella de la llave: "}
                      </span>
                      {String(d.fingerprint ?? "")
                        .toUpperCase()
                        .match(/.{1,4}/g)
                        ?.join(" ")}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-x-5">
                    {pollId ? (
                      <Link
                        href={`/polls/${pollId}`}
                        className="inline-flex min-h-11 items-center text-[15px] font-bold"
                      >
                        Ver la votación
                      </Link>
                    ) : null}
                    {issueId && viewer.isBoard ? (
                      <Link
                        href={`/board/issues/${issueId}`}
                        className="inline-flex min-h-11 items-center text-[15px] font-bold"
                      >
                        Ver el problema
                      </Link>
                    ) : null}
                    <span className="text-[14px] leading-5 text-ink-muted">
                      Sello{" "}
                      <span className="font-mono">
                        {entry.hash
                          .slice(0, 8)
                          .toUpperCase()
                          .replace(/(.{4})/, "$1 ")}
                        …
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="rounded-md border border-line bg-surface p-5">
            No hay entradas{before ? " anteriores" : " todavía"}.
          </p>
        )}

        <div className="flex flex-wrap gap-x-6">
          {entries.length === PAGE && oldest ? (
            <Link href={`/log?before=${oldest}`} className="inline-flex min-h-11 items-center font-bold">
              Ver entradas anteriores
            </Link>
          ) : null}
          {before ? (
            <Link href="/log" className="inline-flex min-h-11 items-center font-bold">
              Volver a las más recientes
            </Link>
          ) : null}
        </div>
      </div>

      <aside className="order-first flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-md border border-line bg-surface p-5 lg:order-none">
        <LogCheckIntro />
        <ChainCheckButton />
      </aside>
    </div>
  );
}
