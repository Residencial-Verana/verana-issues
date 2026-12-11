@AGENTS.md

# Verana: context for coding agents

Platform for the 82 houses of Residencial Verana (Huehuetenango, Guatemala). Houses report problems, AI groups them, problems shared by 2+ houses enter a public ranking, the junta picks problems and drafts options, and every house votes. The majority result binds the junta. Maintainer: Henry, Casa E-11.

Read `README.md` for setup. This file covers conventions, decisions and what is left.

## Non-negotiable conventions

- **Code in English**: tables, columns, functions, routes, components, variables, tokens, commit messages.
- **UI text in Spanish, formal "usted"** ("Reporte un problema", "¿Ve un problema?"). The role is shown as "la junta" (code: `board`). "Administración" means office staff (code: `staff`), not the junta.
- **Houses, never people.** No person names anywhere in the app or the database. Houses are written `E-11` and shown as "Casa E-11". Use E-11 as the example house.
- **Commits** are authored as `Henry Campos <henry.campos@galileo.edu>` (already set as repo-local git config; check with `git config user.email`).
- **Secrets**: `SUPABASE_SECRET_KEY` and `OPENAI_API_KEY` are server-only (`import "server-only"`). Never log them, never commit `.env.local`.
- **Every write goes through the server** (Server Actions / Route Handlers). Sensitive writes go through `security definer` SQL functions; RLS stays closed on sensitive tables.

## Stack and gotchas

- Next.js 16.5 (App Router), React 19.3, TypeScript, Tailwind 4 (`@theme inline`), Supabase (`@supabase/ssr`), zod, openai SDK, vitest.
- **This is not the Next.js from training data.** Middleware is now `src/proxy.ts`. Read `node_modules/next/dist/docs/` before using an API you are unsure of. If `PageProps`/`LayoutProps` types are missing, run `npx next typegen`.
- `cacheComponents` is off on purpose: it conflicts with cookie sessions.
- Fonts come from `@fontsource/*` (Atkinson Hyperlegible Next and Mono, Montserrat), not `next/font/google`.
- Design tokens live in `design/tokens.json`. `npm run tokens` (runs before dev and build) writes `src/app/tokens.css`. Don't edit `tokens.css` by hand. Themes: Día (light) and Noche (dark), following the phone's setting.
- No component library yet; components are hand-made with the tokens. Icons: Lucide if needed. Charts are plain HTML bars, no chart library.

## Checks before every commit

```bash
npm run typecheck && npm run lint && npm test && npm run build
npm run test:db   # needs a local Postgres; uses PGHOST/PGPORT/PGUSER
```

`test:db` creates a throwaway database, applies `supabase/tests/supabase_stub.sql` (fake `auth` schema and roles), the migrations, then `supabase/tests/schema_test.sql`. Add a check there for every new rule in SQL.

## Running it locally

- Node 22+. On Henry's Mac the default `node` is 20: prefix commands with `PATH=/opt/homebrew/opt/node@22/bin:$PATH`.
- `npx supabase start` (Docker) runs Supabase locally; `npx supabase db reset` applies the migrations and `supabase/seed.sql` (local only: demo issues, a staff account and fixed codes for E-11 and B-7, listed at the top of the seed). `.env.local` points at the local stack.
- `test:db` on this Mac: `PGHOST=/tmp PGPORT=5432 PGUSER=$(whoami) npm run test:db`.
- Without `OPENAI_API_KEY`, reports are still saved, without an issue (see below).

## What exists (step 1, done)

- **Schema** `supabase/migrations/20261209000100_init.sql`:
  - Roster: `houses` (code `^[A-G]-[0-9]{1,2}$`, block, voter owner/tenant, active), `house_accounts` (one Supabase Auth user per house), `board_members`, `staff_users`.
  - Problems: `issues` (status enum reported → ranked → selected → in_comments → in_vote → decided → in_progress → resolved → confirmed), `reports` (impact bother/home/urgent), `endorsements` ("a mí también"). View `issue_ranking`: counts only, 2+ houses.
  - Polls: `polls`, `poll_options` (1–4), `poll_comments`, `poll_participation` (who voted, no timestamp), `ballots` (what was voted, random receipt `XX-XXXX`, no house, no timestamp), `used_tokens`.
  - Helpers: `current_house_id()`, `is_board()`, `is_staff()`, `log_event()`.
  - Trust: `audit_log` (append-only, SHA-256 chain), `polls_freeze` (rules frozen on open; quorum = active houses / 2 + 1), `close_poll()` (publishes a hash of all receipts), `cast_ballot()` (the only way to vote; early close when an option reaches the majority).
- **Houses** `20261209000200_houses.sql`: the 82 houses. A-1..16, B-1..14, C-1..14, D-1..10, E-2..14 (no E-1), F-1..13, G-1..2. The commercial Local does not vote. Majority and quorum: 42. Mirrored in `src/lib/houses.ts`.
- **House sign-in**: access code like `E11-7KQ2-M9XD-4HPA` (`src/lib/codes.ts`, safe alphabet without 0/O/1/I/L). User `house-e-11@verana.local`, password = the code. The printed QR opens `/sign-in#c=CODE`; the fragment never reaches the server. Staff sign in at `/sign-in?staff=1`. Public sign-ups are disabled.
- **Roster** `/roster` (staff only): issue/re-issue a code (re-issuing signs the house out everywhere), print the card with QR, set who votes (owner/tenant).
- **Shell**: `AppHeader` (nav Inicio · Reportar · Votaciones · Junta (board) · Padrón (staff)), `HouseTag`, `StatusChip`, skip link, footer with commit SHA. Home shows the ranking from `issue_ranking`.
- `/polls`, `/board` are placeholders.

## What exists (step 2, done)

- **Report** `/report`: form from the "Reportar" design (problem, optional solution, impact). While the house types, `POST /api/issues/similar` (a Route Handler, because Server Actions run one at a time) calls `similar_issues()`: Spanish full-text search, accents ignored, results more than half as relevant as the best one, top 3. "A mí también" adds/removes an `endorsements` row through the house session (`setEndorsement`).
- **AI** `classifyReport()` in `src/lib/ai.ts` (`responses.parse` + `zodTextFormat`): match to an open issue or draft a new title/summary, category, `names_people` with a cleaned text (names and houses become "[dato quitado]"; only the cleaned text is stored, `redacted = true`), `in_tension`. `src/lib/classification.ts` checks the answer (unknown ids dropped, lengths). If the AI is off or fails, the report is saved with `issue_id = null`, never lost and never published unfiltered.
- **Filing** `submitReport` → `file_report()` (security definer, `service_role` only, called with the secret key after the server checked the house and ran the AI, so houses cannot publish issue titles that skipped the filter). New issues are logged as `issue.created` without the reporting house. Limit: 10 reports per house per 24 h.
- Migration `20261209000300_reports.sql`: `issue_houses()`, `similar_issues()`, `file_report()`.

## What exists (step 3, done)

- **Live ranking** (home, `ranking-list.tsx`): triggers on `reports`, `endorsements` and `issues` call `realtime.send` with an empty payload on the public topic `ranking`; the browser then `router.refresh()`es, so data still comes through RLS. `issue_ranking` shows `reported` issues as `ranked` and adds `urgent` (houses that marked the report urgent). On phones the summary hides behind "Ver detalle".
- **Junta** `/board` (layout calls `requireBoard()`): reports without an issue (placed with `move_reports`) and every open issue with counts from the `issue_counts` view (also below 2 houses). `/board/issues/[id]`: reports with their house, AI digest, select / back to ranking, merge, split (checkboxes tied to `#split-form`), and the issue's history from `issue_log()`.
- **Regrouping** goes only through `merge_issues()` and `move_reports()` (security definer, board only, logged as `issue.merged` / `reports.moved` with the junta house as actor and never the reporting houses). Direct writes are closed: the board may only `update` issues (status and title, both logged by `issues_audit`), never insert/delete issues or update reports. Issues with any poll cannot be regrouped. Issues left with no house are deleted.
- **AI digest** `digestIssue()` (`src/lib/ai.ts`, report text only, never house codes): main points and proposed solutions; the AI names report numbers and `sanitizeDigest()` does the counting. Cached in `issue_digests` (written with the secret key, read by the board) under a hash of the report ids; streamed in with Suspense.
- **Poll setup** `/board/issues/[id]/poll`: question and 2–4 options, house proposals from the digest, word-list neutrality check (`src/lib/neutrality.ts`, also enforced on the server), the 4-item checklist. Drafts are private and only drafts can change options (RLS). `publish_poll()` moves poll to `comments` and the issue to `in_comments`: comments until 8:00 p. m. (Guatemala) two days later, then 3 days of voting (`pollSchedule()` shows the same dates). One live poll per issue.
- Migration `20261210000100_board.sql`.

## What exists (step 4, done)

- **Lifecycle on time**, no scheduler: `advance_polls()` opens polls whose comments ended (issue → `in_vote`) and closes polls whose time ran out. Every poll page, the home page and the vote route call it first; it only acts on what is due. Automatic changes are logged as "Sistema" through the `verana.actor` setting that `current_actor()` reads.
- **Closing** `close_poll()`: fingerprint, then the issue becomes `decided` only with quorum and a single winner, otherwise back to `selected` for the junta.
- **Comments** `/polls/[id]` while `comments`: options as they will look, a comment form (`addComment`, 5 per house per poll), own comments. Only the junta reads them (poll setup page, `#comments`), with the house. The junta can still adjust options during comments through `edit_published_poll()`, logged as `poll.edited` with the new options.
- **Voting** `/polls/[id]` while `open`: `VoteForm` with a native `<dialog>` (`showModal()`: focus stays inside, Esc closes, focus starts on "Revisar"). The vote goes to `POST /api/polls/[id]/vote`, a Route Handler so the choice never appears in dev logs of Server Function arguments (also off in `next.config.ts`). The receipt is made in the browser (`generateReceipt()`), shown once, never put in a URL or storage. Live participation grid via the `polls` Realtime topic.
- **Ballot secrecy**: houses cannot `select` from `ballots` at all; rows come back in insertion order and could be lined up with participation. After closing, `poll_receipts()` (sorted by receipt) and `poll_results()` are the only way in.
- **Results** `/polls/[id]` when `closed`: bars in option order, "Ganó" only when decided, quorum statement, receipt lookup, and "Comprobar la huella aquí" recomputes the SHA-256 fingerprint in the browser from the published list.
- **Home** shows the live poll (comments or open) with turnout and quorum mark, and the last closed poll; `/polls` lists all.
- Migration `20261210000200_voting.sql`.

## What exists (step 5, done)

- **Public log** `/log` (every signed-in user; footer link "Registro público", and every "registro público" mention links to it): newest first, 50 per page (`?before=<id>`), actor, time, entry number, short hash, the event in words (`describeEvent()` in `src/lib/audit.ts`), links to the poll and, for the junta, to the issue.
- **Chain check in the browser**: "Comprobar todo el registro" downloads `audit_chain()` (the exact text each hash was made from) and `verifyChain()` recomputes every SHA-256 and link, then shows the latest hash to write down. `audit_log_chain()` is pinned to UTC, because `at::text` depends on the session time zone. `rowHash()` is tested against real database rows.
- `poll.status_changed` now carries `poll_id` and `issue_id`.
- **Mobile pass** at 320 px: no page scrolls sideways, every control is at least 44 px. Fieldsets get `min-w-0` (they do not shrink by default). The roster's table scroller is `relative`, otherwise the `sr-only` text in its cells escapes and widens the page. Option titles in the poll setup take their own line in narrow cards (`@container` with Tailwind 4's `@max-xs:` variant, not `max-@xs:`).
- **Dialog and copy**, checked against modern-web-guidance: the native modal has no extra role, `overscroll-behavior: contain` on `dialog:modal` and its backdrop (in `globals.css`), and focus starts on "Revisar" by hand (React's `autoFocus` does not write the attribute). "Copiado" sits in a `role="status"` outside the button, also reports failure, and clears itself.
- **Demo case in `seed.sql`**: ratify agreements 1–3 of the 25/11/2026 minutes. Agreement 1 (court 14–20 h) closed and decided, 57 votes. Agreement 2 (scooters only on the court) open, 27 votes. Agreement 3 (parking at Q300/month) in comments, with 3 house comments. Dates are relative to the reset. The wording of the options is a placeholder until the junta sends the exact text of the minutes.
- Migration `20261210000300_log.sql`.

## Blind signatures (done, before the first real vote)

- Voting is two requests. `POST /api/polls/[id]/ballot` (house session): `take_ballot()` records participation and the server blind-signs a token with the poll's key (`src/lib/ballot-keys.ts`, signing happens before `take_ballot` so a refused house gets nothing). Then, after a random 2–6 s, `POST /api/ballots` with `credentials: "omit"`: verify the signature (`@cloudflare/blindrsa-ts`, RSABSSA-SHA384-PSS-Randomized), then `cast_blind_ballot()` (service role only) spends the token in `used_tokens` and inserts the ballot. `cast_ballot()` is gone.
- `src/proxy.ts`'s matcher skips `api/ballots`: that route must never read or refresh a session.
- One 2048-bit key per poll in `poll_keys` (service role only), made lazily by `pollPublicKey()` the first time an open vote is shown. `set_poll_key()` keeps the first key if two pages race and logs `poll.key_created` with the SPKI fingerprint. The browser refuses to vote unless its key's fingerprint equals the logged one.
- `cast_blind_ballot()` refuses more ballots than participation rows. `close_poll()` and the results page count ballots that arrived for quorum; results say how many houses took a ballot whose vote never arrived.
- The signed ballot lives only in memory: if the page closes between the two steps, the house is marked as voted but its vote is lost (the page warns with `beforeunload` and offers "Reintentar" when the network fails). A retry after a lost answer gets "used" and shows the receipt sent then.
- Not solved: the host sees IP and time of both requests; with few concurrent voters they can be paired. The private key sits in the database, so its admin could sign ballots, but never more than the unused ones.

## Certificate (done)

- Closed polls show "Certificado de la votación" to every house: `GET /api/polls/[id]/certificate` (session required) builds a PDF with `pdf-lib` (`src/lib/certificate.ts`): result, dates, quorum, houses that took a ballot, every receipt with its option, the closing hash, the key fingerprint, the newest `audit_log` hash, and a QR to the results page. Fonts: Atkinson Hyperlegible Next and Mono, embedded and subset (`@pdf-lib/fontkit`, read from `@fontsource` at request time; `outputFileTracingIncludes` in `next.config.ts` ships them with the route). Their Latin subset has no thin spaces, so `clean()` swaps the ones `Intl` puts in times.
- "Descargar certificado" is always there; "Compartir" (share sheet, e.g. straight to WhatsApp) is added where `navigator.canShare({ files })` allows it, which includes Chrome on desktop. The PDF is fetched once and kept. If the browser refuses to share after the fetch (the tap's activation expired), the next tap shares it. The junta sees "envíelo hoy al grupo de WhatsApp".
- `pollOutcome()` (`src/lib/outcome.ts`) is the one place that decides winner, tie and quorum for both the page and the PDF.

## Junta membership (done)

- The junta is a set of houses in `board_members` (house id only). A board member signs in with its own house code; `is_board()` and `requireBoard()` check the table.
- Staff mark it in `/roster` (column "Junta", a checkbox with a confirm; `setBoardMember` writes through the staff session). The native `switch` attribute was skipped: Chrome needs a polyfill.
- Trigger `board_members_audit` (migration `20261210000500_board_members_log.sql`) logs `board.member_added` / `board.member_removed` for every change, including straight SQL (actor "Sistema"). `update` is revoked: rows are only added or removed.
- `/log` shows "La junta hoy" under its intro, so every house sees who can read report authorship.

## Report photos (done)

- A report carries up to 3 photos (`src/lib/photos.ts` holds the limits). The browser shrinks each one in a worker (`report/photo-worker.ts`) with Squoosh's codecs (`@jsquash/resize` Lanczos, `@jsquash/webp` at quality 82, then 72 and 62 if it is still over 1.4 MB) to at most 1920 px a side. Redrawing drops EXIF, so no GPS or camera data is sent, and `createImageBitmap` applies the rotation first. Safari's canvas cannot encode WebP, which is why it is WASM. The file input has no `name`: only the WebP copies are sent.
- `submitReport` checks every file again (`webpSize()` reads the WebP header; size and side limits), uploads them under random names to the private `report-photos` bucket with the secret key, and passes `[{path, width, height}]` to `file_report()` (column `reports.photos`, at most 3). If filing fails, the uploads are removed. `experimental.serverActions.bodySizeLimit` is 4.5 MB, Vercel's own cap.
- The bucket has no storage policies. `signReportPhotos()` signs 1-hour links only for reports the caller already read through RLS, so only the junta sees them (on `/board` and the issue page). The form asks to avoid faces and plates.
- `classifyReport()` also gets the photos (`detail: "low"`, about 85 tokens each) to understand and group the report; the junta digest does not. Photos are junta-only but the title and summary are public, so the prompt forbids describing people, plates, house numbers or vehicles, and `sanitizeClassification()` drops an answer whose title or summary holds a house code or a Guatemalan plate (the report is kept without an issue for the junta to place). OpenAI receives the photos: tell the junta and the houses.
- Houses can no longer insert into `reports` directly (policy dropped): every report goes through `file_report()`.

## Demo through ngrok (done)

- `npm run demo` (`scripts/demo.sh`) serves a production build from this computer on port 3100 through ngrok, built with `NEXT_PUBLIC_SITE_URL` = the ngrok address (card QR codes) and `NEXT_PUBLIC_SUPABASE_THROUGH_APP=1`.
- The local Supabase must never be exposed whole: its secret key is the same on every computer. In that mode the browser reaches Supabase through the app on four paths only (`rewrites()` in `next.config.ts`: realtime websocket, `rpc/audit_chain`, `auth/v1/token`, signed photo links). Everything else is 404, and the proxy sends visitors without a session to sign-in first. `src/lib/supabase/browser.ts` keeps the server's cookie name, since it derives from the URL's host; `signReportPhotos()` returns relative links.

## Design critique pass (done)

- **Shared confirm** `src/components/confirm.tsx`: `useConfirm()` (native `<dialog>`, focus starts on the safe button, Esc cancels) and `ConfirmSubmit` for server forms. Used for merging issues, publishing a poll (shows the question, options and dates), and every roster change. Do not use `window.confirm`.
- **Times** never break between the number and "p. m.": `formatWhen`/`formatLong` join them with non-breaking spaces. A sentence ending in a time must not add its own period (`.replace(/\.?$/, ".")`).
- **Vote**: the receipt screen shows the chosen option and says to write it down now; a lost answer that already arrived shows "Su voto llegó", not an error. Results confirm an exact receipt match ("Su voto se contó"), and anyone can paste the certificate's fingerprint to compare it. The house's own square is outlined in the grid.
- **Sign-in** keeps the typed code or email after an error; QR errors say so.
- **Report**: after sending, the success panel replaces the form and takes focus; a body error focuses the field.
- **Log**: entry hashes are called "Sello" (chain), poll hashes "Huella del cierre"/"Huella de la llave". The check is first on phones and asks to note only the first 8 characters.
- **Junta**: disclosures carry a chevron; the issue history reuses `describeEvent()` for poll events; status changes read «a» (antes: «de»). Poll setup lists what is missing to publish and warns before leaving with unsaved changes.
- **Roster**: an issued card scrolls into view and takes focus; closing it or issuing another before printing asks first (the code is shown only once). Results appear in the changed row.
- `(app)/error.tsx` (uses `retry`) and `not-found.tsx`, in Spanish.
- **Loading skeletons**: every page with data of its own has a `loading.tsx` that renders what needs no data for real (titles, intros, fixed side boxes, the junta banner from its layout) and skeletons only where data goes. The fixed parts live in `src/app/(app)/intros.tsx`, used by both the page and its `loading.tsx`, so the text never drifts. `Skeleton`, `Line` and `Block` are in `src/components/skeleton.tsx` (`aria-busy` + `inert` + `aria-hidden`, one delayed "Cargando…" status); shared shapes in `src/app/(app)/skeletons.tsx`; styles in `globals.css` (tone mixed from the nearest background, `--skeleton-base`; shimmer only without reduced motion; `GrayText` in forced colors). Give `Line` the real text's size classes so bars sit on the real line pitch. `/report` has no skeleton on purpose: it is a form with no data, so its links use `prefetch` (full page ahead of time) and, without a boundary, the old screen stays until it arrives. The home page lives in the `(home)` route group so its `loading.tsx` never wraps other pages. Page titles are 28 px on phones, 36 px from `sm`.
- Left for later (features, not fixes): result line on closed poll cards, merging near-duplicate ranking items, an "en ejecución" flow after a decision, batch card printing and roster filters, grouping the junta home as a work queue, saving report drafts, filtering the log.

## What's next (demo plan)

1. ~~Repo, schema + RLS, house sign-in, roster.~~
2. ~~**Report + "a mí también" + AI.**~~ Original plan: One server function `classifyReport()` in `src/lib/ai.ts` using the openai SDK, model from `AI_MODEL` (default `gpt-6-luna`), structured output with zod. Input: the list of open issues plus the new text. Output: match to an existing issue or a new one, category, whether it names a house or person (filter personal accusations), whether it's a "tense" topic with opposing positions. No embeddings. While typing, suggest similar existing issues so the house can endorse instead of duplicating. The junta can merge/split groups, logged in `audit_log`.
3. ~~**Live ranking + junta view.**~~ Left for later: the design's "Viene de: …" line under each poll option is not stored; the neutrality check is a word list, not the AI. Original plan: Supabase Realtime on the ranking; ranking in % of houses with a severity signal. On phones the cards show title, status and count, with a "Ver detalle" toggle for the summary. `/board`: see which house filed each report (only the junta sees authorship; the public sees content and counts), select issues, and the PollSetup screen to draft up to 4 options.
4. ~~**Voting.**~~ Left for later: a poll opens or closes only when someone loads a page after its time (fine with 82 houses; a `pg_cron` job calling `advance_polls()` would make it exact); the closing fingerprint leaves the app through the certificate PDF (see above), sent by the junta to the WhatsApp group. Original plan: Comments phase (about 2 days) before options freeze, then 3 days of voting or early close at 42 votes for one option. Vote screen, confirm dialog (focus trap + Esc), receipt screen (receipt generated in the browser, copy button with `aria-live` "Copiado"), live participation grid (one square per house, A-1 to G-2; a map view was tried and rejected), results only after close, full receipt list published so anyone can recount.
5. ~~**Audit log UI, mobile polish, sample data**~~ Left for later: the seed's log entries all carry the reset time (the trigger sets `at`); the option wording needs the minutes' exact text. (first demo case: vote on agreements 1–3 of the 25/11/2026 minutes: court hours 14–20 h, scooters only on the court, parking rental at Q300/month).

Not designed yet: sign-in screen polish. The comments screen and the junta's comment list were designed in code in step 4 following the design system. Follow the existing design system and ask Henry before inventing new patterns.

**Before the first real vote:** ~~blind RSA signatures~~ (done, see above), nightly `supabase db dump` backup via GitHub Action, verification commission with read access to the log, signed commitment from the junta, and a test vote on a harmless topic.

## Product rules to respect

- The vote result obliges the junta to execute it. If the winning option turns out impossible, the junta publishes why and brings the topic back to a vote.
- Nobody (junta, staff, developer) can see what a house voted. Who-voted and what-was-voted are never linkable: no shared IDs, no timestamps, no request-body logs.
- The developer has no admin role in production.
- Anything the junta or staff changes (codes, merges, poll rules, closes) leaves a row in `audit_log`.
- Accessibility: WCAG 2.1 AA. 44 px touch targets, visible focus ring, non-breaking spaces in times ("14 h"), `aria-live` for "Reporte recibido" and "Copiado".

## Still pending with the junta

Final quorum (42 proposed), who votes for each house (owner decides between owner/tenant, to be confirmed), recording the commitment to execute results in the minutes, and naming the verification commission.

## Design references

- Design system "Verana": https://claude.ai/artifact/HQ1hyGt7DBYZmH6SkrDVCk
- Demo screens (desktop and phone: home, report, vote, receipt, results, junta problem view, poll setup): https://claude.ai/artifact/NjUDrEEscuFz1susVQCgRX

Both links are private to Henry. If you can't open them, ask him for screenshots of the screen you're building.

## Infrastructure

- GitHub: https://github.com/Residencial-Verana/verana-issues (public, Henry's personal account, not the Abo one).
- Supabase and Vercel free tiers, created with Henry's personal account and handed to the junta later (Supabase: invite as org Owner; Vercel: the junta re-imports the repo).
- Free-tier risks: Supabase pauses after a week without activity and has no backups; Vercel Hobby is non-commercial only.
