/** Words that tell the houses which option to prefer instead of describing it. */
const LOADED = /(?<!\p{L})(mejor(es)?|peor(es)?|obvi[oa]s?|obviamente|just[oa]s?|injust[oa]s?|lógic[oa]s?|absurd[oa]s?|ridícul[oa]s?|sensat[oa]s?|irresponsables?)(?!\p{L})/giu;

/** Loaded words found in a poll text, lowercased and without repeats. */
export function loadedWords(text: string): string[] {
  return [...new Set([...text.matchAll(LOADED)].map((match) => match[0].toLowerCase()))];
}
