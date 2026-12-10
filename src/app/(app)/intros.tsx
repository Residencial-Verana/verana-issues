import Link from "next/link";
import type { ReactNode } from "react";
import { TOTAL_HOUSES } from "@/lib/houses";

// The parts of each page that need no data. The page and its loading.tsx both render them,
// so while the data loads the house already reads the real title and explanation.

const titleClass =
  "font-display text-[28px] leading-[34px] font-semibold text-balance sm:text-[36px] sm:leading-[42px]";

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className={titleClass}>{children}</h1>;
}

export function HomeRankingIntro() {
  return (
    <div>
      <h2 id="ranking" className={titleClass}>
        Lo que más afecta a las casas
      </h2>
      <p className="mt-2 text-ink-muted">
        Problemas que reportan 2 casas o más, ordenados por cuántas casas los comparten. Se actualiza en tiempo real.
      </p>
    </div>
  );
}

export function HomeHowTo() {
  return (
    <>
      <section className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
        <h2 className="text-[20px] leading-[26px] font-bold">¿Ve un problema?</h2>
        <p className="text-ink-muted">Repórtelo en un minuto. Si otra casa ya lo reportó, súmese con un toque.</p>
        <Link
          href="/report"
          prefetch
          className="inline-flex min-h-12 items-center justify-center rounded-md border-2 border-terracotta px-5 text-[15px] font-bold no-underline"
        >
          Reportar un problema
        </Link>
      </section>
      <section className="flex flex-col gap-3 border-t border-line pt-5">
        <h2 className="text-[20px] leading-[26px] font-bold">Cómo se decide</h2>
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>Las casas reportan problemas y proponen soluciones.</li>
          <li>Lo que comparten 2 casas o más sube al ranking.</li>
          <li>La junta estudia los primeros y prepara opciones.</li>
          <li>Las casas votan: una casa, un voto. La junta ejecuta lo que gane.</li>
        </ol>
      </section>
    </>
  );
}

export function ReportIntro() {
  return (
    <div>
      <PageTitle>Reportar un problema</PageTitle>
      <p className="mt-2 text-ink-muted">
        Describa lo que pasa, no a quién lo causa. La junta verá que el reporte es de su casa; las demás casas solo
        verán el problema.
      </p>
    </div>
  );
}

export function ReportAside() {
  return (
    <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
        <h2 className="text-[20px] leading-[26px] font-bold">Un buen reporte</h2>
        <ul className="flex list-disc flex-col gap-2 pl-[22px]">
          <li>Un problema por reporte.</li>
          <li>Qué pasa, dónde y desde cuándo.</li>
          <li>Sin nombres ni números de otras casas: si los escribe, la plataforma los quita antes de guardarlo.</li>
        </ul>
      </section>
      <section className="flex flex-col gap-3 border-t border-line pt-5">
        <h2 className="text-[20px] leading-[26px] font-bold">Qué pasa después</h2>
        <ol className="flex list-decimal flex-col gap-2 pl-[22px]">
          <li>Su reporte se agrupa con otros iguales.</li>
          <li>Si lo comparten 2 casas o más, aparece en el ranking.</li>
          <li>La junta lo estudia y, si lo elige, prepara opciones para votar.</li>
        </ol>
      </section>
    </aside>
  );
}

export function PollsIntro() {
  return (
    <div>
      <PageTitle>Votaciones</PageTitle>
      <p className="mt-2 text-ink-muted">Una casa, un voto. El voto es secreto y la junta ejecuta lo que gane.</p>
    </div>
  );
}

export function LogIntro() {
  return (
    <div className="flex flex-col gap-2">
      <PageTitle>Registro público</PageTitle>
      <p className="text-ink-muted">
        Todo lo que hacen la junta, administración o el sistema queda aquí, en orden. Nadie puede editar ni borrar una
        entrada. El registro nunca contiene votos ni dice qué casa reportó qué.
      </p>
    </div>
  );
}

/** The log's side box, without its button (the page adds it). */
export function LogCheckIntro() {
  return (
    <>
      <h2 className="text-[20px] leading-[26px] font-bold">Compruebe el registro</h2>
      <p>
        Cada entrada lleva un sello hecho con su contenido y con el sello de la anterior. Si alguien cambiara o borrara
        una entrada vieja, los sellos dejarían de encadenarse.
      </p>
      <p className="text-[14px] leading-5 text-ink-muted">
        Anote los primeros 8 caracteres del sello más reciente. Si otro día la cadena ya no pasa por él, el registro se
        cambió.
      </p>
    </>
  );
}

export function BoardIntro() {
  return (
    <div>
      <PageTitle>Junta</PageTitle>
      <p className="mt-2 text-ink-muted">
        Estudie los problemas, corrija los grupos cuando la IA se equivoque y prepare las votaciones.
      </p>
    </div>
  );
}

export function PollSetupIntro() {
  return (
    <>
      <PageTitle>Preparar la votación</PageTitle>
      <p className="text-ink-muted">
        Pocas opciones, distintas entre sí y que se puedan ejecutar. Las casas las comentan 2 días; luego quedan fijas y
        se votan 3 días.
      </p>
    </>
  );
}

export function RosterIntro() {
  return (
    <>
      <PageTitle>Padrón</PageTitle>
      <p className="mt-2 max-w-[640px] text-ink-muted">
        Las {TOTAL_HOUSES} casas con voto. Entregue a cada casa su tarjeta con código y anote quién vota: el propietario
        o su inquilino. Marque también qué casas forman la junta. Cada cambio queda en el{" "}
        <Link href="/log">registro público</Link>.
      </p>
    </>
  );
}
