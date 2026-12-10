import { describe, expect, it } from "vitest";
import { formatLong, formatWhen, pollSchedule } from "./dates";

describe("pollSchedule", () => {
  it("closes comments at 8 p. m. Guatemala two days later, then votes for 3 days", () => {
    // Wednesday 9 Dec 2026, 10:00 a. m. in Guatemala.
    const { commentsClose, votingClose } = pollSchedule(new Date("2026-12-09T16:00:00Z"));
    expect(commentsClose.toISOString()).toBe("2026-12-12T02:00:00.000Z");
    expect(formatLong(commentsClose)).toMatch(/^viernes, 11 de diciembre, 8:00/);
    expect(votingClose.toISOString()).toBe("2026-12-15T02:00:00.000Z");
  });

  it("uses the Guatemala date late at night, not the UTC one", () => {
    // Wednesday 9 Dec, 11:30 p. m. in Guatemala is already Thursday in UTC.
    const { commentsClose } = pollSchedule(new Date("2026-12-10T05:30:00Z"));
    expect(commentsClose.toISOString()).toBe("2026-12-12T02:00:00.000Z");
  });
});

describe("times", () => {
  it("never break between the hour, a. and m.", () => {
    for (const text of [formatWhen("2026-12-08T02:00:00Z"), formatLong("2026-12-08T15:05:00Z")]) {
      expect(text).toMatch(/\d\u00a0[ap]\.\u00a0m\.$/);
    }
  });
});
