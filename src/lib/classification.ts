// Checks the AI's answer before anything is stored. Pure, so it can be tested.

export type OpenIssue = { id: string; title: string; summary: string };

export type RawClassification = {
  match_issue_id: string | null;
  title: string;
  summary: string;
  category: string;
  names_people: boolean;
  clean_body: string;
  clean_solution: string;
  in_tension: boolean;
};

export type Classification = {
  /** An open issue the report belongs to, or null for a new issue. */
  issueId: string | null;
  /** Title and summary for a new issue. */
  title: string;
  summary: string;
  category: string;
  inTension: boolean;
  /** The text to store: with names and house references removed when there were any. */
  body: string;
  solution: string;
  redacted: boolean;
};

/**
 * House codes ("E-11") and Guatemalan plates ("P-123BCD", "M 456KLM") in public text. The title and summary go to
 * the ranking, while photos are for the junta only: whatever the AI read off a photo must not reach them.
 */
const IDENTIFIES = /\b[A-G]-\d{1,2}\b|\b[A-Z]{1,2}[- ]?\d{3}[- ]?[A-Z]{3}\b/;

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export function sanitizeClassification(
  raw: RawClassification,
  input: { body: string; solution: string; openIssues: OpenIssue[] },
): Classification | null {
  const title = clip(raw.title.trim(), 140);
  if (title.length < 3) return null;
  // Not worth a retry: the report is kept without an issue and the junta places it by hand.
  if (IDENTIFIES.test(raw.title) || IDENTIFIES.test(raw.summary)) return null;

  const body = raw.names_people ? raw.clean_body.trim() : input.body;
  const solution = raw.names_people ? raw.clean_solution.trim() : input.solution;
  // A cleaned text that no longer fits the table means the AI answer is unusable.
  if (body.length < 10 || body.length > 2000 || solution.length > 1000) return null;

  return {
    // Only an id we sent: the model must not invent one.
    issueId: input.openIssues.some((issue) => issue.id === raw.match_issue_id) ? raw.match_issue_id : null,
    title,
    summary: clip(raw.summary.trim(), 600),
    category: raw.category,
    inTension: raw.in_tension,
    body,
    solution,
    redacted: raw.names_people,
  };
}
