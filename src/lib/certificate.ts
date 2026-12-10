import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { formatLong } from "./dates";
import { optionLetter, pollOutcome, type ResultRow } from "./outcome";

export type CertificateData = {
  issueTitle: string;
  question: string;
  results: ResultRow[];
  receipts: { receipt: string; option_position: number }[];
  voters: string[];
  tookBallot: number;
  total: number;
  quorum: number;
  openedAt: string;
  closedAt: string;
  closeHash: string;
  keyFingerprint: string | null;
  log: { id: number; hash: string } | null;
  url: string;
  generatedAt: Date;
};

const PAGE: [number, number] = [595.28, 841.89]; // A4
const MARGIN = 50;
const WIDTH = PAGE[0] - 2 * MARGIN;
const INK = rgb(0.17, 0.16, 0.17);
const MUTED = rgb(0.42, 0.4, 0.4);
const LINE = rgb(0.86, 0.84, 0.81);
const SUNKEN = rgb(0.93, 0.92, 0.9);

// The app's own fonts, embedded so the certificate looks the same in every PDF reader.
// Read from @fontsource; next.config.ts adds them to the certificate route's server bundle.
const FONT_DIR = join(process.cwd(), "node_modules/@fontsource");
const fontFile = (family: "next" | "mono", weight: 400 | 700) =>
  join(FONT_DIR, `atkinson-hyperlegible-${family}/files/atkinson-hyperlegible-${family}-latin-${weight}-normal.woff`);

// The fonts' Latin subset has no thin or narrow spaces, which Intl puts in times.
const clean = (text: string) => text.replace(/[\u2009\u202f\u00a0\u200b]/g, " ");
const group = (hex: string) =>
  hex
    .toUpperCase()
    .match(/.{1,4}/g)
    ?.join(" ") ?? "";

/** The PDF a house shares after a poll closes: result, every receipt, and the hashes that pin them. */
export async function buildCertificate(d: CertificateData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(clean(`Certificado de votación: ${d.issueTitle}`));
  pdf.setAuthor("Residencial Verana");
  pdf.setCreator("Verana");
  pdf.setCreationDate(d.generatedAt);
  pdf.registerFontkit(fontkit);
  // Subset: only the glyphs used go in the file.
  const [sans, bold, mono, monoBold] = await Promise.all(
    (
      [
        ["next", 400],
        ["next", 700],
        ["mono", 400],
        ["mono", 700],
      ] as const
    ).map(async ([family, weight]) => pdf.embedFont(await readFile(fontFile(family, weight)), { subset: true })),
  );

  let page!: PDFPage;
  let y = 0;
  const newPage = () => {
    page = pdf.addPage(PAGE);
    y = PAGE[1] - MARGIN;
  };
  const ensure = (height: number) => {
    if (y - height < MARGIN + 28) newPage();
  };

  /** Word-wraps, and breaks words longer than a line (hashes) by character. */
  function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
    const lines: string[] = [];
    let line = "";
    for (const word of clean(text).split(" ")) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= max) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = word;
      while (font.widthOfTextAtSize(line, size) > max) {
        let cut = line.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > max) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  type TextOptions = { font?: PDFFont; size?: number; color?: typeof INK; gap?: number; x?: number; max?: number };
  function write(
    text: string,
    { font = sans, size = 10.5, color = INK, gap = 4, x = MARGIN, max = WIDTH }: TextOptions = {},
  ) {
    for (const line of wrap(text, font, size, max)) {
      ensure(size * 1.4);
      page.drawText(line, { x, y: y - size, size, font, color });
      y -= size * 1.4;
    }
    y -= gap;
  }
  function heading(text: string) {
    ensure(48);
    y -= 12;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + WIDTH, y }, thickness: 0.75, color: LINE });
    y -= 12;
    write(text, { font: bold, size: 13, gap: 6 });
  }
  function fact(label: string, value: string, valueFont = sans) {
    write(label, { size: 9, color: MUTED, gap: 0 });
    write(value, { font: valueFont, gap: 6 });
  }

  const outcome = pollOutcome(d.results, d.quorum);
  const pct = (n: number) => (outcome.cast ? Math.round((n / outcome.cast) * 100) : 0);

  // ---- Header and result
  newPage();
  write("RESIDENCIAL VERANA · CERTIFICADO DE VOTACIÓN", { font: bold, size: 9, color: MUTED, gap: 8 });
  write(d.issueTitle, { font: bold, size: 20, gap: 6 });
  write(d.question, { size: 12, gap: 10 });
  write(
    outcome.decided
      ? `Decidido: ganó la opción ${optionLetter(outcome.winner!.option_position)}, «${outcome.winner!.title}».`
      : outcome.tie
        ? "Sin decisión: hubo un empate. El tema vuelve a la junta."
        : "Sin decisión: no se alcanzó el quórum. El tema vuelve a la junta.",
    { font: bold, size: 12, gap: 10 },
  );

  for (const row of d.results) {
    const count = `${row.votes} ${row.votes === 1 ? "voto" : "votos"} · ${pct(row.votes)} %`;
    const countWidth = mono.widthOfTextAtSize(count, 10);
    const lines = wrap(`${optionLetter(row.option_position)}   ${row.title}`, bold, 10.5, WIDTH - countWidth - 16);
    ensure(lines.length * 15 + 16);
    page.drawText(count, { x: MARGIN + WIDTH - countWidth, y: y - 10.5, size: 10, font: mono, color: INK });
    write(lines.join(" "), { font: bold, max: WIDTH - countWidth - 16, gap: 2 });
    page.drawRectangle({ x: MARGIN, y: y - 6, width: WIDTH, height: 6, color: SUNKEN });
    page.drawRectangle({ x: MARGIN, y: y - 6, width: (WIDTH * pct(row.votes)) / 100, height: 6, color: INK });
    y -= 16;
  }

  // ---- Facts
  heading("Datos de la votación");
  fact("Abrió", formatLong(d.openedAt));
  fact("Cerró", formatLong(d.closedAt));
  fact(
    "Votaron",
    `${outcome.cast} de ${d.total} casas (${Math.round((outcome.cast / d.total) * 100)} %). Quórum: ${d.quorum} casas, ${
      outcome.quorumMet ? "se alcanzó" : "no se alcanzó"
    }.`,
  );
  if (d.tookBallot > outcome.cast) {
    const lost = d.tookBallot - outcome.cast;
    fact(
      "Votos que no llegaron",
      `${lost} ${lost === 1 ? "casa pidió su papeleta" : "casas pidieron su papeleta"}, pero su voto no llegó: no se cuenta.`,
    );
  }

  // ---- Hashes
  heading("Huellas");
  fact("Huella del cierre (SHA-256 de todos los comprobantes)", group(d.closeHash), monoBold);
  if (d.keyFingerprint) fact("Llave de las papeletas", group(d.keyFingerprint), mono);
  if (d.log)
    fact(
      `Registro público, entrada #${d.log.id} (la más reciente al generar este certificado)`,
      group(d.log.hash),
      mono,
    );

  // ---- How to check, with a QR to the results page
  heading("Cómo comprobarlo");
  const qrSize = 92;
  ensure(qrSize + 8);
  const top = y;
  const qr = await pdf.embedPng(await QRCode.toBuffer(d.url, { margin: 1, width: 360, errorCorrectionLevel: "M" }));
  page.drawImage(qr, { x: MARGIN + WIDTH - qrSize, y: top - qrSize, width: qrSize, height: qrSize });
  const textMax = WIDTH - qrSize - 18;
  write("1. Escanee el código o abra el enlace del pie de página y toque «Comprobar la huella aquí».", {
    max: textMax,
  });
  write(
    "2. O recalcule la huella: SHA-256 del texto «COMPROBANTE:número de opción» de cada voto (A = 1, B = 2…), en el orden de la lista de abajo y separados por comas. Debe dar la huella del cierre.",
    { max: textMax },
  );
  write("3. Guarde este archivo: si la app cambiara un voto después, esta copia lo demostraría.", { max: textMax });
  y = Math.min(y, top - qrSize - 8);

  // ---- Houses that voted (never what they voted)
  heading(`Casas que pidieron su papeleta (${d.voters.length})`);
  write("Se sabe quién votó, nunca qué votó cada casa.", { size: 9, color: MUTED, gap: 4 });
  write(d.voters.join(" · "), { font: mono, size: 9.5 });

  // ---- Every receipt with its option
  heading(`Comprobantes (${d.receipts.length})`);
  write("En orden de comprobante. Busque el suyo: debe tener la opción que eligió.", { size: 9, color: MUTED, gap: 6 });
  const columns = 4;
  const columnWidth = WIDTH / columns;
  for (let i = 0; i < d.receipts.length; i += columns) {
    ensure(14);
    d.receipts.slice(i, i + columns).forEach((r, c) => {
      page.drawText(`${r.receipt}  ${optionLetter(r.option_position)}`, {
        x: MARGIN + c * columnWidth,
        y: y - 9.5,
        size: 9.5,
        font: mono,
        color: INK,
      });
    });
    y -= 14;
  }

  // ---- Footer on every page
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const footer = clean(`Generado el ${formatLong(d.generatedAt)} · ${d.url}`);
    p.drawText(footer, { x: MARGIN, y: MARGIN - 16, size: 7.5, font: sans, color: MUTED, maxWidth: WIDTH - 70 });
    const number = `Página ${i + 1} de ${pages.length}`;
    p.drawText(number, {
      x: MARGIN + WIDTH - sans.widthOfTextAtSize(number, 7.5),
      y: MARGIN - 16,
      size: 7.5,
      font: sans,
      color: MUTED,
    });
  });

  return pdf.save();
}

/** "certificado-ruido-en-la-cancha-2026-12-07.pdf" */
export function certificateFileName(issueTitle: string, closedAt: string): string {
  const slug = issueTitle
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/, "");
  const day = new Date(new Date(closedAt).getTime() - 6 * 3_600_000).toISOString().slice(0, 10);
  return `certificado-${slug || "votacion"}-${day}.pdf`;
}
