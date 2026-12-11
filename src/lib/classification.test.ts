import { describe, expect, it } from "vitest";
import { sanitizeClassification, type RawClassification } from "./classification";

const input = {
  body: "La casa E-11 deja la basura afuera todos los días.",
  solution: "",
  openIssues: [{ id: "issue-1", title: "Basura en la entrada", summary: "" }],
};

const raw: RawClassification = {
  match_issue_id: "issue-1",
  title: "Basura fuera de los contenedores",
  summary: "Bolsas de basura afuera.",
  category: "cleaning",
  names_people: true,
  clean_body: "La casa [dato quitado] deja la basura afuera todos los días.",
  clean_solution: "",
  in_tension: false,
};

describe("sanitizeClassification", () => {
  it("stores the cleaned text when the report names a house", () => {
    const result = sanitizeClassification(raw, input);
    expect(result?.body).not.toContain("E-11");
    expect(result?.redacted).toBe(true);
    expect(result?.issueId).toBe("issue-1");
  });

  it("keeps the original text when nothing was removed", () => {
    const result = sanitizeClassification({ ...raw, names_people: false, clean_body: "otra cosa" }, input);
    expect(result?.body).toBe(input.body);
    expect(result?.redacted).toBe(false);
  });

  it("ignores an issue id the model invented", () => {
    expect(sanitizeClassification({ ...raw, match_issue_id: "made-up" }, input)?.issueId).toBeNull();
  });

  it("clips long titles and rejects empty ones", () => {
    expect(sanitizeClassification({ ...raw, title: "x".repeat(300) }, input)?.title).toHaveLength(140);
    expect(sanitizeClassification({ ...raw, title: " " }, input)).toBeNull();
  });

  it("rejects a public title or summary that names a house or a plate", () => {
    expect(sanitizeClassification({ ...raw, title: "Carro P-123BCD en el parqueo de visitas" }, input)).toBeNull();
    expect(sanitizeClassification({ ...raw, summary: "Un pickup M 456KLM ocupa la banqueta." }, input)).toBeNull();
    expect(sanitizeClassification({ ...raw, title: "Basura frente a E-11" }, input)).toBeNull();
    // Prices and measures are not plates.
    expect(
      sanitizeClassification({ ...raw, summary: "Alquiler de parqueo a Q300 por mes, 20 m de banqueta." }, input),
    ).not.toBeNull();
  });

  it("rejects a cleaned text too short to store", () => {
    expect(sanitizeClassification({ ...raw, clean_body: "[dato]" }, input)).toBeNull();
  });
});
