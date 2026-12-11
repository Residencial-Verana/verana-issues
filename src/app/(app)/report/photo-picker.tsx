"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { MAX_PHOTOS, MAX_SIDE } from "@/lib/photos";
import type { PhotoRequest, PhotoResponse } from "./photo-worker";

export type PreparedPhoto = { file: File; url: string; width: number; height: number };

const FAILURES: Record<Extract<PhotoResponse, { ok: false }>["reason"], (name: string) => string> = {
  unreadable: (name) => `No se pudo abrir «${name}». Pruebe con una foto en JPG o PNG.`,
  "too-big": (name) => `«${name}» tiene demasiado detalle para enviarla. Pruebe con otra foto.`,
};

/**
 * Up to MAX_PHOTOS photos, each shrunk in a worker to WebP before it is kept, so the form only ever holds
 * the small version. The parent owns the list and the count still being prepared: it sends, waits and clears.
 */
export function PhotoPicker({
  photos,
  setPhotos,
  preparing,
  setPreparing,
}: {
  photos: PreparedPhoto[];
  setPhotos: Dispatch<SetStateAction<PreparedPhoto[]>>;
  preparing: number;
  setPreparing: Dispatch<SetStateAction<number>>;
}) {
  const [error, setError] = useState("");
  const worker = useRef<Worker | null>(null);
  const nextId = useRef(0);

  useEffect(() => () => worker.current?.terminate(), []);

  function prepare(file: Blob) {
    worker.current ??= new Worker(new URL("./photo-worker.ts", import.meta.url), { type: "module" });
    const id = nextId.current++;
    const target = worker.current;
    return new Promise<PhotoResponse>((resolve) => {
      const listen = ({ data }: MessageEvent<PhotoResponse>) => {
        if (data.id !== id) return;
        target.removeEventListener("message", listen);
        resolve(data);
      };
      target.addEventListener("message", listen);
      target.postMessage({ id, file } satisfies PhotoRequest);
    });
  }

  async function add(list: FileList) {
    const room = MAX_PHOTOS - photos.length - preparing;
    const chosen = Array.from(list).slice(0, Math.max(0, room));
    const problems = list.length > chosen.length ? [`Puede adjuntar hasta ${MAX_PHOTOS} fotos por reporte.`] : [];
    setError("");
    setPreparing((count) => count + chosen.length);
    // One at a time: a phone photo takes tens of megabytes while it is decoded.
    for (const original of chosen) {
      const result = await prepare(original);
      if (result.ok) {
        const file = new File([result.webp], "foto.webp", { type: "image/webp" });
        const url = URL.createObjectURL(file);
        setPhotos((current) => [...current, { file, url, width: result.width, height: result.height }]);
      } else {
        problems.push(FAILURES[result.reason](original.name));
      }
      setPreparing((count) => count - 1);
    }
    setError(problems.join(" "));
  }

  function remove(photo: PreparedPhoto) {
    URL.revokeObjectURL(photo.url);
    setPhotos((current) => current.filter((item) => item !== photo));
  }

  const full = photos.length + preparing >= MAX_PHOTOS;

  return (
    <div className="flex flex-col gap-2">
      <p id="photos-label" className="text-[15px] leading-5 font-bold">
        Fotos <span className="font-normal text-ink-muted">(opcional)</span>
      </p>
      <p id="photos-help" className="text-[14px] leading-5 text-ink-muted">
        Hasta {MAX_PHOTOS}. Solo la junta las ve. Antes de enviarlas se achican a {MAX_SIDE} px por lado y pierden la
        ubicación y los datos de la cámara. Evite que se vean caras o placas.
      </p>

      {photos.length + preparing > 0 ? (
        <ul aria-labelledby="photos-label" className="flex flex-wrap gap-3">
          {photos.map((photo, index) => (
            <li key={photo.url} className="flex flex-col items-start gap-1">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local blob preview */}
              <img
                src={photo.url}
                alt={`Foto ${index + 1}`}
                width={photo.width}
                height={photo.height}
                className="h-28 w-auto max-w-40 rounded-sm border border-line bg-sunken object-cover"
              />
              <button
                type="button"
                onClick={() => remove(photo)}
                aria-label={`Quitar foto ${index + 1}`}
                className="min-h-11 text-[15px] font-bold text-terracotta hover:text-terracotta-strong"
              >
                Quitar
              </button>
            </li>
          ))}
          {Array.from({ length: preparing }, (_, index) => (
            <li
              key={`preparing-${index}`}
              aria-hidden="true"
              className="flex h-28 w-36 items-center justify-center rounded-sm border border-dashed border-line-strong bg-sunken p-2 text-center text-[14px] leading-5 text-ink-muted"
            >
              Preparando…
            </li>
          ))}
        </ul>
      ) : null}

      {full ? null : (
        <label className="inline-flex min-h-12 cursor-pointer items-center self-start rounded-md border-2 border-terracotta bg-surface px-5 text-[15px] font-bold text-terracotta hover:bg-orange-tint has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus">
          {photos.length ? "Agregar otra foto" : "Agregar fotos"}
          <input
            type="file"
            accept="image/*"
            multiple
            aria-describedby="photos-help"
            className="sr-only"
            onChange={(event) => {
              if (event.target.files?.length) void add(event.target.files);
              // The same photo can be picked again after removing it.
              event.target.value = "";
            }}
          />
        </label>
      )}

      <p role="status" className="sr-only">
        {preparing ? `Preparando ${preparing === 1 ? "1 foto" : `${preparing} fotos`}…` : ""}
      </p>
      {error ? (
        <p role="alert" className="text-[15px] leading-[22px] text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
