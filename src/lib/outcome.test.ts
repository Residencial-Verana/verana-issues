import { describe, expect, it } from "vitest";
import { pollOutcome } from "./outcome";

const rows = (...votes: number[]) => votes.map((v, i) => ({ option_position: i + 1, title: `Opción ${i + 1}`, votes: v }));

describe("pollOutcome", () => {
  it("decides with quorum and a single winner", () => {
    expect(pollOutcome(rows(38, 19), 42)).toMatchObject({ cast: 57, decided: true, winner: { option_position: 1 } });
  });
  it("does not decide without quorum, even with a clear winner", () => {
    expect(pollOutcome(rows(30, 5), 42)).toMatchObject({ quorumMet: false, decided: false, winner: null, tie: false });
  });
  it("does not decide on a tie", () => {
    expect(pollOutcome(rows(25, 25), 42)).toMatchObject({ quorumMet: true, decided: false, tie: true });
  });
});
