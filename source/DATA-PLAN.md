# Data Plan

## Context provenance
- `For an SMB owner who posts regularly: point Muse at a feed or source you follow, and every new item becomes a drafted social post — deduped by content fingerprint, approval-gated, never auto-posted.` (verbatim build request; defines the one job)
- `You set the watch once; Muse checks on your schedule and drafts — nothing posts until you approve.` (verbatim build request; required board copy)
- `Social Media Studio — it packages videos for social, not feed items into drafted posts; partial overlap only.` (verbatim build request; honest duplicate note to surface in the Space)
- Huginn source https://github.com/huginn/huginn named as inspiration only; brief explicitly says Do NOT install Huginn — Space runs on house rails only.
- Executor dispatch pattern copied from virtual-influencer-studio's createCharacter spawnTask pattern (house pattern, read from ~/workspace/ts-spaces/virtual-influencer-studio/server/src/actions.ts).

## Tested sources
### User-provided feed URLs (runtime, executor-fetched)
**Used by**: check jobs via executor spawnTask — fetch RSS/Atom, follow HTML autodiscovery (link rel=alternate type=application/rss+xml), fail honestly if no feed found
**Test command**: No build-time feed to probe — feeds are member-supplied at runtime. Pattern verified against the brief's executor contract and the house spawnTask dispatch pattern in virtual-influencer-studio.
**Sample output**: N/A at build time; empty board is the honest starting state.
**Processing**: Fingerprint = hash of item guid/url + title; dedupe against FeedSource.seenFingerprints; one draft per new fingerprint; draft includes source link; never auto-post, never auto-approve.

### Social Media Studio receiveitem (executor package lane)
**Used by**: queuePackage -> package job -> executor calls Social Media Studio receiveitem with source=feed-to-post, sourceRef=feed item URL, title=item title, description=approved draft copy, firstComment=source link, autoPackage=false
**Test command**: Contract taken verbatim from the build request; executor records the returned item id via recordPackageResult.
**Processing**: Posting stays in Social Media Studio; this Space never posts.

## Writers' Room gate (added 2026-12-06)
- `The feed to posts needs to go through a writers room first` (verbatim edit request) + gate design in `~/workspace/feed-to-post/writers-room/PENDING-DRAFTS-PREP.md` (prepared by the main agent from Dave's order, read at build time): pipeline becomes Feed item → raw draft → **Writers' Room** → member approval → package to Social Media Studio.
- Seats: (1) Hook/Angle writer — lead with why it matters, not the version number; (2) Copy/Voice editor — plain, member's voice, tight; (3) Brand Guardian / claims check — facts only from the feed item, no invented claims or metrics.
- Output per draft: rewritten post copy + writers notes + claims-pass flag, recorded via the executor's `recordWritersRoomResult` on a `writers_room` job (`queueWritersRoom` queues + dispatches; `recordCheckResult` auto-queues a room job for every new raw draft). Original raw draft preserved in `rawCopy` and shown for comparison; a claims pass promotes the rewrite into `draftCopy`; a failed claims check flags the draft and keeps the raw copy live.
- Gate enforcement is server-side: `approveDraft` and `queuePackage` refuse any draft whose `writersStatus` is not `cleared` (with a claims pass on record) or `bypass`.
- Source link stays OUT of the rewritten post body — it rides as the first comment on packaging (existing package lane already does firstComment = source link).
- Pre-gate bypass: drafts already packaged before the gate existed (live: draft 1 → Social Media Studio item 25) are migrated to `writersStatus = 'bypass'` and labelled in the UI, never silently rewritten. Migration `0003_writers_room_gate.sql` also backfills `rawCopy` from `draftCopy` for all existing drafts.
- Follow-up owned by the main agent after this edit (per the prep doc): queue the 4 pending live drafts (ids 7–10) through the new lane and write back the prepared treatments; update the executor README + `feed-to-post-executor` cron body for the `writers_room` job kind.

## Design Engine wiring (added 2026-12-07, Dave's order: "Fix Feed-to-Post's Second Check fails and re-check it" — mirrors the Award-Level Website Rebuild Space's wiring)
The Design Engine is Dave's own design system on this machine — it is read by the executor agent, not fetched by the artifact server:
- Master contract: `~/workspace/design-engine/DESIGN.md` — **Warm skin — codified 2026-12-05**
- Kit: `~/workspace/design-engine/kit/tokens.css`, `~/workspace/design-engine/kit/components.css`, `~/workspace/design-engine/kit/PATTERNS.md`
- Skill: `~/workspace/custom-skills/design-engine/SKILL.md` (mandates: start from the contract, two-pass critique, build only from the kit, 5-width finish gate blocks handoff)
- Trade sheets: none covers this Space — a Muse app surface uses the master contract directly (per the contract's "How each surface uses this contract" table: Spaces take palette, type, radius, kit components from the master).

How it is wired:
- **Executor write-backs**: the executor contract in `server/src/actions.ts` (step 0) orders the executor to read DESIGN.md and the kit files before starting, and `recordCheckResult`, `recordWritersRoomResult`, and `recordPackageResult` now REQUIRE a `designEngine` provenance object (contractPath, contractVersion, tradeSheet, token palette with token+hex+role, displayType, bodyType, critiqueNotes). The server-side `checkContractPath` refuses any contractPath that does not name the real `~/workspace/design-engine/DESIGN.md`. Stored as JSON in `jobs.design_engine_json` (migration `0004_add_design_engine_provenance_to_jobs.sql`).
- **Reads**: `getStudio` (new `recentJobs`) and `getSource` expose the parsed `designEngine` on each job record. Jobs recorded before this wiring return `designEngine: null` — an honest "predates the wiring" record, never backfilled with a fabricated one (verified live 2026-12-07: the 6 pre-wiring jobs read back null; a write-back with a wrong contractPath is refused with the provenance error, and one with the real path passes the check).

### Token reconciliation (contract → theme.css, 2026-12-07)
| Contract token | Hex | Role | theme.css variable |
|---|---|---|---|
| Paper | `#FBFAF7` | Canvas — warm paper | `--bg` (already matched) |
| Ink | `#1E2B24` | Primary text on paper | `--text` (was `#16281f` — that value is Green Deep, reserved by the contract for bands/hover) |
| Green | `#234434` | THE accent — headings, primary actions, links | `--accent` (already matched) |
| Green Deep | `#16281F` | Hero / closing bands, button hover | (not a theme.css token; appears only as component tint, see note) |
| Muted | `#5F6D63` | Secondary text, captions | `--dim` (was `#5c6a61`) |
| Border | `#E3DED2` | Warm hairlines | `--border` (was `#e8e2d6`) |
| Accent Pale | `#E7EFE4` | Chip / badge fill, ghost-button hover | `--accent-soft` (was `#eef3ee`) |
| Card | `#FFFFFF` | Cards on Paper | `--surface` (already matched) |
| Danger | `#C0392B` | Errors / destructive only | `--danger` (was `#9a3412`) |
| Focus | `#234434` | Focus rings (2px, offset 3px) | `--color-focus` (new token) |

Type pairing kept: Cormorant Garamond display + DM Sans body; card radius 16px kept. Nothing else was restyled.

**Honest note on App.tsx hexes:** component-level hex literals in `client/src/App.tsx` (e.g. `#234434` buttons, `#eef3ee` / `#f3efe6` chip fills, `#fdf6e3` / `#7a5b12` in-room tints, `#fdf0e9` / `#9a3412` flagged tints, `#c9d4c9` link underline) are pre-existing tints of the same Green / Danger hues from before this wiring — they are not new accents and were not introduced by the reconciliation; only the theme.css semantic tokens were reconciled to the contract values above, per the fix order's scope ("Do not restyle anything else").

### Two-pass critique record
- **Pass 1 — plan from the contract:** the board keeps the warm skin it already wore (Paper canvas, Green accent, Cormorant/DM Sans, 16px cards, win-card-style stat tiles and source/draft cards per kit/PATTERNS.md Space patterns) and is reconciled token-by-token to the master contract table above. No trade sheet applies; no new components, hexes, fonts, radii, or shadows.
- **Pass 2 — what the critique changed:** (1) the kit's keyboard focus rule was missing entirely — added to theme.css from `kit/components.css` (`--color-focus` #234434, 2px outline, 3px offset), extended to every interactive element (`a, button, input, select, textarea, summary, [tabindex]`); (2) theme.css tokens reconciled to the contract (Ink, Muted, Border, Accent Pale, Danger — table above); (3) every `text-[11px]` in App.tsx raised to `text-xs` (12px, the contract's minimum scale step), pipeline pills and status chips given `py-1.5` minimum vertical padding, and the source-card URL line changed from truncate/clip to wrap (`[overflow-wrap:anywhere]`). Nothing else changed: no copy, no pipeline behaviour, no new accents.

## Finish gate — Second Check fix run (2026-12-07)
Run on the rebuilt Space after the fixes above (Design Engine skill §5 + house layers). Method, stated plainly: the audit harness renders only desktop (1440) + phone (390) and its probe offers no arbitrary viewports, no script injection, and no axe — so the full gate was run locally with the same Chromium the audit uses (via the Hatch sandbox launcher + Playwright route interception): the freshly built client from `.space-build` was served in-process and its `./actions` calls answered with the real `getStudio` payload captured from the live Space via `artifact.invoke_action` (1 source, 10 drafts, 6 jobs — the same record the audit rendered). Google Fonts is unreachable from this sandbox (the audit's egress lockdown blocks it too), so renders use the fallback serif/sans stack; layout, colour, and focus evidence is unaffected. Evidence bundle: `~/workspace/ts-spaces/feed-to-post/finish-gate-2026-12-07/` (`run-gate.mjs`, `studio.json`, `gate-report.json`, screenshots).

- **Screenshots at all 5 widths** (`screenshot-360.png`, `screenshot-768.png`, `screenshot-1024.png`, `screenshot-1440.png`, `screenshot-1920.png`, full-page): horizontal overflow measured **0px at every width** and **zero clipped elements** at every width — including the source-card URL line, which the previous audit recorded clipped by 43px at 390px and now wraps (`[overflow-wrap:anywhere]`). The harness audit of the same build (2026-12-07T15:29Z) independently reports mobile overflow 0 and no clipped elements.
- **WCAG checklist on the rendered page:** focus visible (2.4.7) — PASS, see tab-pass below; contrast (1.4.3) — PASS, 22 distinct text/background combinations measured from computed styles, minimum ratio **4.96:1**, all ≥ AA 4.5:1 (Ink on Paper 14.11:1, Muted on Paper 5.22:1, white on Green 10.78:1, Green on Accent-Pale tint 9.6:1); resize/zoom (1.4.4) — PASS after fix (see axe dispositions); reflow (1.4.10) — PASS, 0 overflow at 360px; labels & names (1.3.1 / 4.1.2) — PASS, every form field carries a bound visible label and every control an accessible name (audit aria snapshot); heading order (1.3.1) — PASS, single h1, h2 sections, h3 cards; non-text content (1.1.1) — PASS, the page ships no content images; target size — **PARTIAL at this run, corrected by fix pass 2 below**: the base rule keeps buttons/inputs/selects/textarea/summary ≥ 2.25rem tall, but the draft-title `<a>` links carried no minimum height at all (rendered 22px) and were NOT covered by this claim — they are the residue the platform audits kept counting; text minimum — PASS, no text below 12px remains (every `text-[11px]` raised to `text-xs`).
- **axe-core on the rendered page** (axe-core 4.10.2, runOnly tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`): **0 violations, 27 passes, 1 incomplete rule.** Every finding dispositioned:
  - `meta-viewport` (critical) — **FIXED**: `user-scalable=no` removed from the viewport meta in `client/src/index.html` (it disabled pinch-zoom); re-run after the fix reports zero violations.
  - `color-contrast` (incomplete, 40 nodes) — **reviewed, not a defect**: all 40 nodes are the pipeline pills' `aria-hidden="true"` "→" separators — decorative glyphs carrying no information (the step names beside them carry it), which axe cannot resolve a background for and so files as needs-review. The same ink (Muted on Paper) measured 5.22:1 in the computed-style contrast pass above.
- **Keyboard tab-pass** (headless Chromium, 24 consecutive Tab stops from the top of the board — both form inputs, the cadence select, the submit button, the source-card button, Check now / Pause watch / Remove, draft title links, the raw-draft `<summary>` toggles, and Approve / Edit copy / Discard buttons): **every stop computed `outline: 2px solid rgb(35, 68, 52)` (#234434) with `outline-offset: 3px`** — the kit rule painting on every interactive element class it covers. `focus-first-tab.png` in the evidence bundle shows the ring on the Feed URL input.
- **The previous audit's 20 unnamed blocking defects, named and dispositioned:** they were the audit telemetry counts `mobile_small_text_count: 10` + `mobile_small_targets_count: 10` from the 2026-12-06T21:33Z run. The 10 small-text instances were the `text-[11px]` labels (pipeline strip, copy/writers-notes labels ×4, source stat labels ×4, flagged-rewrite label) — all raised to 12px. The 10 small targets were originally dispositioned here as the same rows' pills and chips at `py-0.5`/`py-1`, raised to `py-1.5` minimum — **that disposition was wrong, and the closing claim that "both classes are gone" is retracted**: two fresh post-fix platform audits (2026-12-07T15:29:34Z and 2026-12-07T15:37:02Z) report `mobile_small_text_count: 0` but `mobile_small_targets_count: 10`, `blocking_defect_count: 10`. The small-text class is confirmed gone; the small-target class was not. The independent narrow re-check (`~/workspace/feed-to-post/second-check/SECOND-CHECK-RECHECK-2026-12-07.md`, item 6) FAILED this item on exactly that residue. Fix pass 2 below addresses it.

### Fix pass 2 — small-target residue (2026-12-07, second fix pass under the same Dave order)
Named by the narrow re-check as the one residual FAIL. Method: rendered measurement at 390px on the built client with the real captured `getStudio` payload (same interception method as the gate above; script `finish-gate-2026-12-07/measure-targets.mjs`, raw output `measure-before.json` / `measure-after.json` in the same bundle).

- **Before (pre-fix build):** 28 interactive elements on the board. Exactly **10 rendered at 22px — the draft-title `<a>` links, one per draft card** (the only `<a>` elements in the app, carrying no minimum height). Every other interactive element measured ≥ 36px: buttons/inputs 38px, select 39px, `<summary>` toggles 36px — all held by the theme.css 36px base rule. The count matches the platform audits' constant `mobile_small_targets_count: 10` in every run, before and after fix pass 1.
- **The chips/pills question, dispositioned by measurement:** status chips (`span`, 28–30px) and pipeline pills (`li`, 28px; the aria-hidden "→" separators 16px) are non-interactive and number 21 + 90 on the board — if the probe counted them, the count could never have been a constant 10. The probe's 10 are the 10 title links; chips/pills styling is therefore left as-is.
- **Fix:** the draft-title link in `DraftCard` (`client/src/App.tsx`) now carries `flex min-h-[2.75rem] items-center` — a 44px minimum hit height. No other element changed; no copy, typography, tokens, or behaviour changed.
- **After (rebuilt):** all 10 title links render at **44px**; the interactive height histogram is 36px ×4 (summaries), 38px ×11, 39px ×1, 44px ×10, 48px ×1, 59px ×1 — no interactive element below the 36px base-rule floor remains. Horizontal overflow at 390px still 0px (`screenshot-390-after-target-fix.png` in the bundle).
- **Telemetry claim, stated honestly:** no fresh platform audit has run against this build yet at the time of writing, so the telemetry is **not claimed cleared** — it stands as `mobile_small_targets_count: 10` per the 15:29Z/15:37Z audits, with the rendered evidence above showing the only sub-36px interactive class now at 44px. Confirmation awaits the next platform audit of the rebuilt Space.

## Long-term data behavior
- **Refresh policy**: No cron added in this build (brief specifies executor dispatch on addSource/checkNow/queuePackage plus a backstop concept; the Space queues jobs and dispatches immediately via spawnTask). Board refetches via getStudio on invalidation.
- **Growth**: One FeedSource per pasted URL; DraftPosts accumulate per check, deduped by fingerprint; Jobs accumulate FIFO.
- **Ordering**: Sources newest first on board; drafts newest first; jobs claimed FIFO oldest first.
- **Time semantics**: lastCheckedAt/nextCheckAt are instants; nextCheckAt = lastCheckedAt + cadence (hourly/daily/weekly); createdAt viewer-local rendering.

## Rejected approaches
- **Tried**: Installing/embedding Huginn
  **Why rejected**: Brief explicitly rejects it (Ruby/Rails + MySQL/PostgreSQL, second credential store, ShellCommandAgent surface; Git Search #119 verdict TAKE-IDEAS). House rails only.
- **Tried**: Fetching/drafting inside the Space actions directly
  **Why rejected**: Brief's data model says the Space never fetches or drafts itself — it queues jobs; the executor (Muse, spawnTask) works the queue.

Imagery not needed: this is a feed/draft pipeline board — no visual subjects; the warm-skin typographic layout carries it, per the brief's design spec.
