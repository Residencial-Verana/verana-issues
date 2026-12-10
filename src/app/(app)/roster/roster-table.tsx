"use client";

import { useState, useTransition } from "react";
import { issueAccessCode, setBoardMember, setVoter, type IssuedCard } from "./actions";

export type RosterHouse = {
  id: string;
  code: string;
  voter: "owner" | "tenant";
  codeIssuedAt: string | null;
  board: boolean;
};

const dateFormat = new Intl.DateTimeFormat("es-GT", { day: "numeric", month: "long", year: "numeric" });

export function RosterTable({ houses }: { houses: RosterHouse[] }) {
  const [card, setCard] = useState<IssuedCard | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function issue(house: RosterHouse) {
    if (house.codeIssuedAt && !confirm(`¿Emitir un código nuevo para la Casa ${house.code}? El código anterior dejará de funcionar.`)) {
      return;
    }
    setBusy(house.id);
    setMessage(null);
    startTransition(async () => {
      const result = await issueAccessCode(house.id);
      setBusy(null);
      if (result.error) setMessage(result.error);
      else if (result.card) setCard(result.card);
    });
  }

  function changeVoter(house: RosterHouse, voter: "owner" | "tenant") {
    setMessage(null);
    startTransition(async () => {
      const result = await setVoter(house.id, voter);
      setMessage(result.error ?? `Casa ${house.code}: ahora vota ${voter === "owner" ? "el propietario" : "el inquilino"}.`);
    });
  }

  function changeBoard(house: RosterHouse, member: boolean, input: HTMLInputElement) {
    const question = member
      ? `¿Agregar la Casa ${house.code} a la junta? Podrá ver qué casa hizo cada reporte y preparar votaciones.`
      : `¿Quitar la Casa ${house.code} de la junta?`;
    if (!confirm(`${question} El cambio queda en el registro público.`)) {
      input.checked = !member;
      return;
    }
    setMessage(null);
    startTransition(async () => {
      const result = await setBoardMember(house.id, member);
      if (result.error) input.checked = !member;
      setMessage(result.error ?? `Casa ${house.code}: ${member ? "ahora es de la junta" : "ya no es de la junta"}.`);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p role="status" aria-live="polite" className={message ? "rounded-sm bg-sky-tint px-4 py-3 text-sky-ink print:hidden" : "sr-only"}>
        {message}
      </p>

      {card ? (
        <section aria-labelledby="card-title" className="flex flex-col gap-4 rounded-md border-2 border-terracotta bg-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
            <h2 id="card-title" className="text-[20px] leading-[26px] font-bold">
              Tarjeta de la Casa {card.houseCode}
            </h2>
            <div className="flex gap-2">
              <button type="button" onClick={() => window.print()} className="min-h-12 rounded-md bg-terracotta px-5 text-[15px] font-bold text-surface hover:bg-terracotta-strong">
                Imprimir
              </button>
              <button type="button" onClick={() => setCard(null)} className="min-h-12 rounded-md border border-line-strong bg-surface px-5 text-[15px] font-bold">
                Listo
              </button>
            </div>
          </div>
          <p className="text-[14px] leading-5 text-ink-muted print:hidden">
            Este código se muestra solo ahora. Imprímalo y entréguelo a la casa a cambio de su firma de recibido.
          </p>
          <div className="print-card mx-auto flex w-full max-w-[420px] flex-col items-center gap-3 rounded-md border border-line p-6 text-center">
            <p className="font-display text-[18px] leading-6 font-semibold tracking-[0.28em]">VERANA</p>
            <p className="font-mono text-[32px] leading-9 font-bold">Casa {card.houseCode}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data URL generated on the server */}
            <img src={card.qrDataUrl} alt={`Código QR para entrar como Casa ${card.houseCode}`} width={220} height={220} />
            <p className="font-mono text-[22px] leading-7 font-bold tracking-[0.08em]">{card.accessCode}</p>
            <p className="text-[15px] leading-[22px]">
              Escanee el código o escríbalo en la plataforma para reportar problemas y votar por su casa.
            </p>
            <p className="text-[14px] leading-5 text-ink-muted">
              Guárdelo: quien tenga este código puede votar por su casa. Si lo pierde, pida uno nuevo en administración.
            </p>
          </div>
        </section>
      ) : null}

      {/* relative: the sr-only text in the cells is absolutely positioned and would otherwise escape the scroller and widen the page. */}
      <div
        role="region"
        aria-label="Casas del padrón"
        tabIndex={0}
        className="relative overflow-x-auto rounded-md border border-line bg-surface print:hidden"
      >
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line text-[14px] leading-5 text-ink-muted">
              <th scope="col" className="px-4 py-3 font-bold">Casa</th>
              <th scope="col" className="px-4 py-3 font-bold">Vota</th>
              <th scope="col" className="px-4 py-3 font-bold">Junta</th>
              <th scope="col" className="px-4 py-3 font-bold">Código</th>
              <th scope="col" className="px-4 py-3"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {houses.map((house) => (
              <tr key={house.id} className="border-b border-line last:border-0">
                <th scope="row" className="px-4 py-2 font-mono font-bold whitespace-nowrap">{house.code}</th>
                <td className="px-4 py-2">
                  <label className="sr-only" htmlFor={`voter-${house.id}`}>
                    Quién vota en la Casa {house.code}
                  </label>
                  <select
                    id={`voter-${house.id}`}
                    defaultValue={house.voter}
                    onChange={(e) => changeVoter(house, e.target.value as "owner" | "tenant")}
                    className="min-h-11 rounded-sm border border-line-strong bg-sunken px-2"
                  >
                    <option value="owner">Propietario</option>
                    <option value="tenant">Inquilino</option>
                  </select>
                </td>
                <td className="px-2 py-2">
                  <label className="inline-flex size-11 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      defaultChecked={house.board}
                      onChange={(e) => changeBoard(house, e.target.checked, e.target)}
                      className="size-[22px] cursor-pointer accent-terracotta"
                    />
                    <span className="sr-only">Casa {house.code} es de la junta</span>
                  </label>
                </td>
                <td className="px-4 py-2 text-[15px] leading-[22px] text-ink-muted">
                  {house.codeIssuedAt ? `Entregado el ${dateFormat.format(new Date(house.codeIssuedAt))}` : "Sin código"}
                </td>
                <td className="px-4 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => issue(house)}
                    disabled={busy !== null}
                    className="min-h-11 rounded-md border-2 border-terracotta px-4 text-[15px] font-bold whitespace-nowrap text-terracotta disabled:border-line disabled:text-ink-muted"
                  >
                    {busy === house.id ? "Emitiendo…" : house.codeIssuedAt ? "Emitir nuevo código" : "Emitir código"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
