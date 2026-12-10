import { describe, expect, it } from "vitest";
import { describeEvent, rowHash, verifyChain, type ChainRow } from "./audit";

// Two real rows from the local database, with accents and «¿», as audit_chain() returns them.
const rows: ChainRow[] = [
  {
    id: 14,
    at: "2026-12-10 06:14:07.639964+00",
    actor: "Casa B-7",
    action: "issue.status_changed",
    details:
      '{"to": "selected", "from": "reported", "issue": "Patinetas y bicicletas fuera de la cancha", "issue_id": "a0000000-0000-0000-0000-000000000002"}',
    prev_hash: "7a96c8e329947e49f5219939886f6f597616c55dbf312db704ed334c193d6bce",
    hash: "ff6d3380c011fbf0dcd3fcad41e98bd256e593fa3926d7e10c7db8c07d9403c3",
  },
  {
    id: 15,
    at: "2026-12-10 06:33:19.649725+00",
    actor: "Casa B-7",
    action: "poll.edited",
    details:
      '{"options": ["Hasta las 8:00 p. m.", "Hasta las 10:00 p. m.", "Hasta las 9:00 p. m."], "poll_id": "2e33ad80-64bb-4c9a-b275-e10eb2563d95", "issue_id": "a0000000-0000-0000-0000-000000000003", "question": "¿Hasta qué hora se puede usar la cancha?"}',
    prev_hash: "ff6d3380c011fbf0dcd3fcad41e98bd256e593fa3926d7e10c7db8c07d9403c3",
    hash: "fa1429ac4d34071f81ac0120d8ef19219c4fd77871de5afd1fac35c81899aae7",
  },
];

describe("rowHash", () => {
  it("matches the hashes the database made, accents included", async () => {
    for (const row of rows) expect(await rowHash(row)).toBe(row.hash);
  });
});

describe("verifyChain", () => {
  async function build(n: number): Promise<ChainRow[]> {
    const chain: ChainRow[] = [];
    let prev = "0".repeat(64);
    for (let id = 1; id <= n; id++) {
      const row = { id, at: `2026-12-0${id} 12:00:00+00`, actor: "Sistema", action: "test", details: `{"n": ${id}}`, prev_hash: prev };
      prev = await rowHash(row);
      chain.push({ ...row, hash: prev });
    }
    return chain;
  }

  it("accepts an intact chain and gives its last hash", async () => {
    const chain = await build(3);
    expect(await verifyChain(chain)).toEqual({ ok: true, count: 3, last: chain[2].hash });
  });

  it("catches an edited row", async () => {
    const chain = await build(3);
    chain[1] = { ...chain[1], actor: "Casa E-11" };
    expect(await verifyChain(chain)).toEqual({ ok: false, id: 2, reason: "hash" });
  });

  it("catches a deleted row", async () => {
    const chain = await build(3);
    expect(await verifyChain([chain[0], chain[2]])).toEqual({ ok: false, id: 3, reason: "link" });
  });
});

describe("describeEvent", () => {
  it("says what happened in words", () => {
    expect(describeEvent("reports.moved", { reports: 1, issue: "Basura" })).toBe("1 reporte pasó a «Basura».");
    expect(describeEvent("house.voter_changed", { house: "E-11", voter: "tenant" })).toBe(
      "En la Casa E-11 ahora vota la persona inquilina.",
    );
    expect(describeEvent("poll.status_changed", { to: "open", poll: "¿Hasta qué hora?" })).toMatch(/^Abrió la votación/);
  });
});
