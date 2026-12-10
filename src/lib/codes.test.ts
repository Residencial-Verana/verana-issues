import { describe, expect, it } from "vitest";
import { SAFE_ALPHABET, generateAccessCode, generateReceipt, parseAccessCode, placeholderAccessCode } from "./codes";
import { ALL_HOUSE_CODES, MAJORITY, TOTAL_HOUSES, compareHouseCodes, houseEmail, normalizeHouseCode } from "./houses";

describe("roster", () => {
  it("has the 82 houses of the site plan, without E-1", () => {
    expect(TOTAL_HOUSES).toBe(82);
    expect(ALL_HOUSE_CODES).not.toContain("E-1");
    expect(ALL_HOUSE_CODES).toContain("E-14");
    expect(ALL_HOUSE_CODES).toContain("G-2");
    expect(new Set(ALL_HOUSE_CODES).size).toBe(82);
  });

  it("needs 42 votes for a majority", () => {
    expect(MAJORITY).toBe(42);
  });

  it("normalizes house codes", () => {
    expect(normalizeHouseCode("e11")).toBe("E-11");
    expect(normalizeHouseCode(" E - 11 ")).toBe("E-11");
    expect(normalizeHouseCode("E-1")).toBeNull();
    expect(normalizeHouseCode("H-1")).toBeNull();
    expect(normalizeHouseCode("A-17")).toBeNull();
  });

  it("builds a house email and sorts codes naturally", () => {
    expect(houseEmail("E-11")).toBe("house-e-11@verana.local");
    expect(["A-10", "B-1", "A-2"].sort(compareHouseCodes)).toEqual(["A-2", "A-10", "B-1"]);
  });
});

describe("access codes", () => {
  it("round-trips through parsing, however it is typed", () => {
    const code = generateAccessCode("E-11");
    expect(code).toMatch(/^E11-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const parsed = parseAccessCode(code.toLowerCase().replace(/-/g, " "));
    expect(parsed).toEqual({ houseCode: "E-11", password: code });
  });

  it("never uses confusable characters", () => {
    const sample = Array.from({ length: 200 }, () => generateAccessCode("A-1").slice(3)).join("");
    for (const ch of sample.replace(/-/g, "")) expect(SAFE_ALPHABET).toContain(ch);
    expect(sample).not.toMatch(/[01OIL]/);
  });

  it("rejects codes for houses that do not exist", () => {
    expect(parseAccessCode("E1-AAAA-BBBB-CCCC")).toBeNull();
    expect(parseAccessCode("Z9-AAAA-BBBB-CCCC")).toBeNull();
    expect(parseAccessCode("E11-AAAA-BBBB")).toBeNull();
  });

  it("makes receipts in the format the database accepts", () => {
    for (let i = 0; i < 50; i++) expect(generateReceipt()).toMatch(/^[A-HJ-NP-Z2-9]{2}-[A-HJ-NP-Z2-9]{4}$/);
  });
});

describe("placeholderAccessCode", () => {
  it("looks like a real code but never belongs to a house", () => {
    for (let i = 0; i < 500; i++) {
      const code = placeholderAccessCode();
      expect(code).toMatch(/^[A-G]\d{1,2}(-[A-HJ-NP-Z2-9]{4}){3}$/);
      expect(parseAccessCode(code)).toBeNull();
    }
  });
});
