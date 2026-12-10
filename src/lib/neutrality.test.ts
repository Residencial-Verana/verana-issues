import { describe, expect, it } from "vitest";
import { loadedWords } from "./neutrality";

describe("loadedWords", () => {
  it("finds words that push a choice", () => {
    expect(loadedWords("La mejor opción, la más justa y lógica")).toEqual(["mejor", "justa", "lógica"]);
  });

  it("ignores neutral descriptions and parts of other words", () => {
    expect(loadedWords("Límite de 24 horas; garita anota las placas")).toEqual([]);
    expect(loadedWords("Ajustar el horario de la cancha")).toEqual([]);
  });
});
