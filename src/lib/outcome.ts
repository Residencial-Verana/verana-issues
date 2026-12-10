export type ResultRow = { option_position: number; title: string; votes: number };

/** How a closed poll ended, as close_poll() decides it: quorum counts ballots that arrived. */
export function pollOutcome(results: ResultRow[], quorum: number) {
  const cast = results.reduce((sum, r) => sum + r.votes, 0);
  const top = Math.max(0, ...results.map((r) => r.votes));
  const winners = results.filter((r) => r.votes === top && top > 0);
  const quorumMet = cast >= quorum;
  const decided = quorumMet && winners.length === 1;
  return { cast, top, quorumMet, decided, winner: decided ? winners[0] : null, tie: quorumMet && winners.length > 1 };
}

export const optionLetter = (position: number) => String.fromCharCode(64 + position);
