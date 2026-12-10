import type { Metadata } from "next";
import Link from "next/link";
import { placeholderAccessCode } from "@/lib/codes";
import { HouseCodeForm } from "./house-code-form";
import { StaffForm } from "./staff-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { staff: staffParam } = await searchParams;
  const staff = staffParam === "1";

  return (
    <div className="min-h-dvh border-t-4 border-orange">
      <main id="content" className="mx-auto flex max-w-[440px] flex-col gap-8 px-4 py-10">
        <div className="flex flex-col gap-2">
          <p className="font-display text-[18px] leading-6 font-semibold tracking-[0.28em]">VERANA</p>
          <h1 className="font-display text-[26px] leading-8 font-semibold">
            {staff ? "Entrada de administración" : "Cada casa cuenta"}
          </h1>
          <p className="text-ink-muted">
            {staff
              ? "Solo para el personal que registra las casas y entrega los códigos."
              : "Entre con el código de su casa para reportar problemas y votar."}
          </p>
        </div>

        <section className="rounded-md border border-line bg-surface p-5">{staff ? <StaffForm /> : <HouseCodeForm placeholder={placeholderAccessCode()} />}</section>

        <p className="text-[14px] leading-5 text-ink-muted">
          {staff ? (
            <Link href="/sign-in" className="inline-flex min-h-11 items-center font-bold">
              Entrar con el código de una casa
            </Link>
          ) : (
            <>
              ¿No tiene código o lo perdió? Pídalo en administración; el código anterior deja de funcionar.{" "}
              <Link href="/sign-in?staff=1" className="inline-flex min-h-11 items-center font-bold">
                Entrada de administración
              </Link>
            </>
          )}
        </p>
      </main>
    </div>
  );
}
