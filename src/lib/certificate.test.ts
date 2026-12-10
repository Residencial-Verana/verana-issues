import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildCertificate, certificateFileName } from "./certificate";

const SAFE = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const code = (n: number) => {
  const c = (k: number) => SAFE[(n * 7 + k * 13) % SAFE.length];
  return `${c(1)}${c(2)}-${c(3)}${c(4)}${c(5)}${c(6)}`;
};

describe("buildCertificate", () => {
  it("fits a full poll of 82 houses, with accents and times, in a few A4 pages", async () => {
    const receipts = Array.from({ length: 82 }, (_, i) => ({ receipt: `${code(i)}`, option_position: (i % 2) + 1 }));
    const bytes = await buildCertificate({
      issueTitle: "Ruido en la cancha por la noche",
      question: "¿Ratifica el acuerdo 1 del acta del 25/11/2026: la cancha se usa de 14 a 20 h?",
      results: [
        { option_position: 1, title: "Sí, ratificar: la cancha abre de 14 a 20 h", votes: 41 },
        { option_position: 2, title: "No ratificar", votes: 41 },
      ],
      receipts,
      voters: Array.from({ length: 82 }, (_, i) => `A-${i + 1}`),
      tookBallot: 83,
      total: 82,
      quorum: 42,
      openedAt: "2026-12-04T02:00:00Z",
      closedAt: "2026-12-08T02:00:00Z",
      closeHash: "1a6499d24c8e21b2f9016707eb197be80ca5bb3c8ecd0fc8d4401164ed6a7304",
      keyFingerprint: "c4bfb54bfca105e5".repeat(4),
      log: { id: 18, hash: "ab".repeat(32) },
      url: "https://verana.example/polls/b0000000-0000-0000-0000-000000000001",
      generatedAt: new Date("2026-12-08T03:00:00Z"),
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(doc.getPageCount()).toBeLessThanOrEqual(3);
    expect(doc.getTitle()).toBe("Certificado de votación: Ruido en la cancha por la noche");
  });
});

describe("certificateFileName", () => {
  it("is plain ASCII with the closing day in Guatemala", () => {
    expect(certificateFileName("Ruido en la cancha por la noche", "2026-12-08T02:00:00Z")).toBe(
      "certificado-ruido-en-la-cancha-por-la-noche-2026-12-07.pdf",
    );
    expect(certificateFileName("¿Árboles?", "2026-12-08T12:00:00Z")).toBe("certificado-arboles-2026-12-08.pdf");
  });
});
