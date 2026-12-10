// Turns the AI's digest of an issue into counts the junta can trust: the AI
// only points at report numbers, the server does the counting. Pure, so it can
// be tested.

export type RawDigest = {
  points: { text: string; reports: number[] }[];
  solutions: { text: string; reports: number[] }[];
};

export type Digest = {
  /** What the reports say, with how many reports say it. */
  points: { text: string; reports: number }[];
  /** Proposed solutions, with how many different houses propose each. */
  solutions: { text: string; houses: number }[];
};

const MAX_POINTS = 4;
const MAX_SOLUTIONS = 6;

/** `reports` are the ones sent to the AI, in order; numbers start at 1. */
export function sanitizeDigest(raw: RawDigest, reports: { houseId: string }[]): Digest {
  const valid = (numbers: number[]) =>
    [...new Set(numbers)].filter((n) => Number.isInteger(n) && n >= 1 && n <= reports.length);
  const text = (value: string) => value.trim().slice(0, 200);

  const points = raw.points
    .map((p) => ({ text: text(p.text), reports: valid(p.reports).length }))
    .filter((p) => p.text.length >= 3 && p.reports > 0)
    .sort((a, b) => b.reports - a.reports)
    .slice(0, MAX_POINTS);

  const solutions = raw.solutions
    .map((s) => ({
      text: text(s.text),
      houses: new Set(valid(s.reports).map((n) => reports[n - 1].houseId)).size,
    }))
    .filter((s) => s.text.length >= 3 && s.houses > 0)
    .sort((a, b) => b.houses - a.houses)
    .slice(0, MAX_SOLUTIONS);

  return { points, solutions };
}
