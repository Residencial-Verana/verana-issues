import { describe, expect, it } from "vitest";
import { sanitizeDigest } from "./digest";

const reports = [{ houseId: "a" }, { houseId: "b" }, { houseId: "a" }];

describe("sanitizeDigest", () => {
  it("counts reports for points and different houses for solutions", () => {
    const digest = sanitizeDigest(
      {
        points: [{ text: "Faltan parqueos", reports: [1, 2, 3] }],
        solutions: [{ text: "Límite de 24 horas", reports: [1, 3] }],
      },
      reports,
    );
    expect(digest.points).toEqual([{ text: "Faltan parqueos", reports: 3 }]);
    expect(digest.solutions).toEqual([{ text: "Límite de 24 horas", houses: 1 }]);
  });

  it("drops report numbers the AI made up and empty items, and sorts by count", () => {
    const digest = sanitizeDigest(
      {
        points: [
          { text: "Inventado", reports: [7, 0] },
          { text: "Uno", reports: [1] },
          { text: "Dos", reports: [1, 2, 2] },
        ],
        solutions: [{ text: " ", reports: [1] }],
      },
      reports,
    );
    expect(digest.points).toEqual([
      { text: "Dos", reports: 2 },
      { text: "Uno", reports: 1 },
    ]);
    expect(digest.solutions).toEqual([]);
  });
});
