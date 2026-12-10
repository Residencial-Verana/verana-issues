"use client";

import { useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
// Phones that can hand a PDF to WhatsApp through the share sheet; elsewhere the file downloads.
const canShareFiles = () =>
  typeof navigator.canShare === "function" &&
  navigator.canShare({ files: [new File([""], "certificado.pdf", { type: "application/pdf" })] });

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement("a"), { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Downloads the certificate PDF, and shares it where the browser can share files (phones, some desktops). */
export function CertificateButton({ pollId, fileName, title }: { pollId: string; fileName: string; title: string }) {
  const canShare = useSyncExternalStore(noSubscribe, canShareFiles, () => false);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState("");
  const [working, setWorking] = useState<"download" | "share" | null>(null);

  async function getFile() {
    if (file) return file;
    const response = await fetch(`/api/polls/${pollId}/certificate`, { cache: "no-store" });
    if (!response.ok) throw new Error(String(response.status));
    const pdf = new File([await response.blob()], fileName, { type: "application/pdf" });
    setFile(pdf);
    return pdf;
  }

  async function run(action: "download" | "share") {
    setStatus("");
    setWorking(action);
    let pdf: File;
    try {
      pdf = await getFile();
    } catch {
      setWorking(null);
      return setStatus("No se pudo preparar el certificado. Intente de nuevo.");
    }
    setWorking(null);
    if (action === "download") return download(pdf);
    try {
      await navigator.share({ files: [pdf], title });
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return;
      // Some browsers only share during the tap itself; the file is ready now, so the next tap works.
      setStatus("El certificado está listo. Toque «Compartir» de nuevo.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => run("download")}
          disabled={working !== null}
          className="min-h-12 rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface hover:bg-terracotta-strong disabled:bg-sunken disabled:text-ink-muted"
        >
          {working === "download" ? "Preparando el certificado…" : "Descargar certificado"}
        </button>
        {canShare ? (
          <button
            type="button"
            onClick={() => run("share")}
            disabled={working !== null}
            className="min-h-12 rounded-md border-2 border-terracotta bg-surface px-5 text-[15px] font-bold text-terracotta disabled:border-line disabled:text-ink-muted"
          >
            {working === "share" ? "Preparando…" : "Compartir"}
          </button>
        ) : null}
      </div>
      <p role="status" className="text-[14px] leading-5 text-ink-muted">
        {status}
      </p>
    </div>
  );
}
