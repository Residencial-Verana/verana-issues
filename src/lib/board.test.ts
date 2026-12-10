import { describe, expect, it } from "vitest";
import { describeLogEntry, shownStatus } from "./board";

describe("board helpers", () => {
  it("shows a reported issue with 2+ houses as ranked", () => {
    expect(shownStatus("reported", 2)).toBe("ranked");
    expect(shownStatus("reported", 1)).toBe("reported");
    expect(shownStatus("selected", 9)).toBe("selected");
  });

  it("describes a move from the side of each issue", () => {
    const entry = { action: "reports.moved", details: { issue_id: "b", issue: "Agua", from_ids: ["a"], reports: 2 } };
    expect(describeLogEntry(entry, "b")).toBe("Llegaron 2 reportes de otro grupo.");
    expect(describeLogEntry(entry, "a")).toBe("Salieron 2 reportes hacia «Agua».");
    expect(describeLogEntry({ ...entry, details: { ...entry.details, reports: 1 } }, "b")).toBe("Llegó 1 reporte de otro grupo.");
  });
});
