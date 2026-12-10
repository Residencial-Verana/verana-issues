"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useConfirm } from "@/components/confirm";
import { issueAccessCode, setBoardMember, setVoter, type IssuedCard } from "./actions";

export type RosterHouse = {
  id: string;
  code: string;
  voter: "owner" | "tenant";
  codeIssuedAt: string | null;
  board: boolean;
};

const dateFormat = new Intl.DateTimeFormat("es-GT", { day: "numeric", month: "short", year: "numeric" });

export function RosterTable({ houses }: { houses: RosterHouse[] }) {
  const [card, setCard] = useState<IssuedCard | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [confirmDialog, ask] = useConfirm();
  // The code is shown only once: until the card is printed, losing it means issuing again.
  const [printed, setPrinted] = useState(false);
  // The result of a change, next to the row that changed (the top message is for screen readers).
  const [rowNote, setRowNote] = useState<{ id: string; text: string; error?: boolean } | null>(null);
  const cardHeading = useRef<HTMLHeadingElement>(null);

  // The card renders above the table: bring it to the clerk who clicked far down the list.
  useEffect(() => {
    if (!card) return;
    cardHeading.current?.scrollIntoView({ block: "start" });
    cardHeading.current?.focus();
  }, [card]);
  useEffect(() => {
    const done = () => setPrinted(true);
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, []);

  const unprintedWarning = () =>
    card && !printed
      ? ask({
          title: `La tarjeta de la Casa ${card.houseCode} no se imprimió`,
          body: <p>Su código no se puede volver a ver. Si sigue, habrá que emitirle otro.</p>,
          confirmLabel: "Seguir sin imprimirla",
          cancelLabel: "Volver a la tarjeta",
          danger: true,
        })
      : Promise.resolve(true);

  function note(house: RosterHouse, text: string, error = false) {
    setRowNote({ id: house.id, text, error });
    setMessage(text);
  }

  async function issue(house: RosterHouse) {
    if (!(await unprintedWarning())) return;
    if (
      house.codeIssuedAt &&
      !(await ask({
        title: `¿Emitir un código nuevo para la Casa ${house.code}?`,
        body: <p>El anterior deja de funcionar al instante y la casa sale de todos sus teléfonos y computadoras.</p>,
        confirmLabel: "Emitir código nuevo",
      }))
    ) {
      return;
    }
    setBusy(house.id);
    setMessage(null);
    startTransition(async () => {
      const result = await issueAccessCode(house.id);
      setBusy(null);
      if (result.error) note(house, result.error, true);
      else if (result.card) {
        setPrinted(false);
        setCard(result.card);
        setMessage(`Tarjeta de la Casa ${house.code} lista para imprimir.`);
      }
    });
  }

  async function changeVoter(house: RosterHouse, voter: "owner" | "tenant", select: HTMLSelectElement) {
    const who = voter === "owner" ? "el propietario" : "el inquilino";
    if (
      !(await ask({
        title: `¿Ahora vota ${who} en la Casa ${house.code}?`,
        body: <p>El cambio queda en el registro público.</p>,
        confirmLabel: "Cambiar",
      }))
    ) {
      select.value = voter === "owner" ? "tenant" : "owner";
      return;
    }
    startTransition(async () => {
      const result = await setVoter(house.id, voter);
      if (result.error) select.value = voter === "owner" ? "tenant" : "owner";
      note(house, result.error ?? `Guardado: vota ${who}.`, Boolean(result.error));
    });
  }

  async function changeBoard(house: RosterHouse, member: boolean, input: HTMLInputElement) {
    const ok = await ask({
      title: member ? `¿Agregar la Casa ${house.code} a la junta?` : `¿Quitar la Casa ${house.code} de la junta?`,
      body: (
        <p>
          {member ? "Podrá ver qué casa hizo cada reporte y preparar votaciones. " : ""}El cambio queda en el registro
          público.
        </p>
      ),
      confirmLabel: member ? "Agregar a la junta" : "Quitar de la junta",
    });
    if (!ok) {
      input.checked = !member;
      return;
    }
    startTransition(async () => {
      const result = await setBoardMember(house.id, member);
      if (result.error) input.checked = !member;
      note(
        house,
        result.error ?? (member ? "Guardado: es de la junta." : "Guardado: ya no es de la junta."),
        Boolean(result.error),
      );
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="sr-only">
        {message}
      </p>
      {confirmDialog}

      {card ? (
        <section
          aria-labelledby="card-title"
          className="flex flex-col gap-4 rounded-md border-2 border-terracotta bg-surface p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
            <h2
              ref={cardHeading}
              tabIndex={-1}
              id="card-title"
              className="scroll-mt-4 text-[20px] leading-[26px] font-bold"
            >
              Tarjeta de la Casa {card.houseCode}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  window.print();
                  setPrinted(true);
                }}
                className="min-h-12 rounded-md bg-terracotta px-5 text-[15px] font-bold text-surface hover:bg-terracotta-strong"
              >
                Imprimir
              </button>
              <button
                type="button"
                onClick={async () => (await unprintedWarning()) && setCard(null)}
                className="min-h-12 rounded-md border border-line-strong bg-surface px-5 text-[15px] font-bold"
              >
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
            <img
              src={card.qrDataUrl}
              alt={`Código QR para entrar como Casa ${card.houseCode}`}
              width={220}
              height={220}
            />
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
              <th scope="col" className="px-4 py-3 font-bold">
                Casa
              </th>
              <th scope="col" className="px-4 py-3 font-bold">
                Vota
              </th>
              <th scope="col" className="px-4 py-3 font-bold">
                Junta
              </th>
              <th scope="col" className="px-4 py-3 font-bold">
                Código
              </th>
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {houses.map((house) => (
              <tr key={house.id} className="border-b border-line last:border-0">
                <th scope="row" className="px-4 py-2 font-mono font-bold whitespace-nowrap">
                  {house.code}
                </th>
                <td className="px-4 py-2">
                  <label className="sr-only" htmlFor={`voter-${house.id}`}>
                    Quién vota en la Casa {house.code}
                  </label>
                  <select
                    id={`voter-${house.id}`}
                    defaultValue={house.voter}
                    onChange={(e) => changeVoter(house, e.target.value as "owner" | "tenant", e.target)}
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
                  {house.codeIssuedAt ? `Emitido el ${dateFormat.format(new Date(house.codeIssuedAt))}` : "Sin código"}
                  {rowNote?.id === house.id ? (
                    <span className={`block font-bold ${rowNote.error ? "text-danger" : "text-olive"}`}>
                      {rowNote.text}
                    </span>
                  ) : null}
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
