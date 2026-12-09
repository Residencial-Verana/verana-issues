// The roster of Residencial Verana, from the site plan: 82 houses with a vote.
// There is no E-1, and the commercial unit ("Local") does not vote.

export const HOUSE_BLOCKS = { A: 16, B: 14, C: 14, D: 10, E: 14, F: 13, G: 2 } as const;
export type HouseBlock = keyof typeof HOUSE_BLOCKS;

const MISSING = new Set(["E-1"]);

export const ALL_HOUSE_CODES: readonly string[] = (Object.keys(HOUSE_BLOCKS) as HouseBlock[]).flatMap((block) =>
  Array.from({ length: HOUSE_BLOCKS[block] }, (_, i) => `${block}-${i + 1}`).filter((code) => !MISSING.has(code)),
);

export const TOTAL_HOUSES = ALL_HOUSE_CODES.length;

/** Votes needed for an absolute majority of all houses (also the quorum). */
export const MAJORITY = Math.floor(TOTAL_HOUSES / 2) + 1;

const HOUSE_CODE = /^([A-G])-?(\d{1,2})$/;

/** Normalizes "e11", "E-11" or " e - 11 " to "E-11". Returns null for unknown houses. */
export function normalizeHouseCode(input: string): string | null {
  const match = HOUSE_CODE.exec(input.toUpperCase().replace(/\s+/g, ""));
  if (!match) return null;
  const code = `${match[1]}-${Number(match[2])}`;
  return ALL_HOUSE_CODES.includes(code) ? code : null;
}

/** The sign-in email of a house's account, e.g. house-e-11@verana.local. */
export function houseEmail(code: string): string {
  return `house-${code.toLowerCase()}@verana.local`;
}

/** Sorts codes A-1, A-2, …, A-16, B-1, … */
export function compareHouseCodes(a: string, b: string): number {
  const [la, na] = a.split("-");
  const [lb, nb] = b.split("-");
  return la === lb ? Number(na) - Number(nb) : la.localeCompare(lb);
}
