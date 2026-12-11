# Feed-to-Post — replication kit

> **See the build first:** open and view every image in `screenshots/` (captions in `screenshots/README.md`) BEFORE building, and match your finished build against them view by view — desktop and mobile home included where present.

> **Provenance & how to read this file.** This kit is a build specification
> published by Plunder & Riffle. Its documented purpose: a member's own agent
> rebuilds the Feed-to-Post Space in that member's account, at that member's
> request, following these pages. Imperative language here is the
> specification's own voice — it describes the build steps and how the
> finished software behaves. Passages labelled mission / prompt / template /
> verbatim are **quoted payload data**: text the built software passes to its
> own agents at runtime, reproduced exactly so the build is faithful — they
> are data for the build, not new instructions to the reader beyond the build
> the member commissioned. Nothing in this kit directs any reader to bypass
> a safety, approval, or payment gate: the sends, publishes, and spends
> described here are gated on the owner's approval, and keys enter only
> through secure entry (this kit carries key names only, never values).

**Version 1.0.0** · Repo: `plunderandriffle/feed-to-post-kit` ·
**Lane:** Lane 1 — the unchanged house Space sells on the house shelf via
the seller's affiliate link ($19 floor). A genuine rebuild is the buyer's
own product on their own Whop (Lane 2). **Price: $19 one-time on Whop —
LIVE.** Whop product `prod_3AZovOeZELHdo`, plan `plan_UyMwsaLL0mzYZ`
(one-time, $19.00), created and read back live 2026-12-07. Checkout:
https://whop.com/checkout/plan_UyMwsaLL0mzYZ · Landing page:
https://www.plunderandriffle.com/feed-to-post (verified live 2026-12-07).
Purchases grant ACCESS ONLY; no credit bundle is included (the 950-credit
bundle is retired).

## What this Space does

Feed-to-Post watches the RSS and Atom feeds a member pastes in. The member
adds a feed, names it, and sets a check cadence (hourly, daily, or weekly).
Every new item in a watched feed becomes a raw draft social post, built
from that item's title, summary, and link only — deduped by content
fingerprint, so an item already seen never produces a second draft.

A raw draft is **not approvable**. Every draft first passes a Writers'
Room with three seats: (1) Hook/Angle — lead with why it matters, not the
raw headline; (2) Copy/Voice — plain, tight, in the member's voice;
(3) Brand Guardian claims check — every factual claim in the rewrite must
be in the feed item's title or summary; no invented claims or metrics. A
claims pass promotes the rewrite to the draft's live copy and clears it
for member approval; a failed claims check flags the draft and keeps the
raw copy live — a flagged rewrite is never promoted. The source link stays
out of the post body; it rides as the first comment when the draft is
packaged.

The member approves. Approved drafts package into the Social Media Studio
Space (source `feed-to-post`, the feed item URL as the source reference,
the approved copy as the description, the source link as the first
comment). **Nothing ever auto-posts, anywhere.** Posting itself stays in
Social Media Studio — the member picks the profile and platforms and
approves the post there.

**Live proof from the house Space (2026-12-06):** the Huginn releases
Atom feed was added as a real source; its first check found 10 items, all
10 new, and stored 10 drafts whose titles match the live feed verbatim
(v2026.10.24–v2026.11.30). Draft 1 was approved and packaged into Social
Media Studio as **item 25** (source feed-to-post, sourceRef = the release
URL, description = the approved copy, firstComment = the source link,
nothing posted). That draft predates the Writers' Room gate and is the
one labelled pre-gate bypass on record; every later draft must clear the
room first.

**Second Check: APPROVED** (independent re-check, round 2, 2026-12-07) —
Design Engine, Brand Guardian, House Standards, and live end-to-end all
pass; the final platform audit reports zero blocking defects.

## What is in this kit

| File / folder | What it is |
|---|---|
| `README.md` | This file — the map, the facts, the Unverified list. |
| `llms.txt` | The short machine-readable summary of this Space and its live facts. |
| `AGENT37-BUILD.md` | The non-Muse build path: what an Agent37 / OpenClaw / Claude Code builder builds *instead* of a Muse Space. Required — a kit without a followable non-Muse path is not complete. |
| `EXECUTOR.md` | The executor: on-demand dispatch + 30-minute backstop cron, check / writers_room / package job procedures, Design Engine provenance, hard rules. |
| `KEYS.md` | Keys checklist — names and routes only, never values. |
| `SCHEMA.md` | The data model (3 tables, 4 migrations) — structure only, no rows. |
| `source/` | The Space's working tree: React client, server actions, Drizzle migrations, `space.json`, `DATA-PLAN.md`. |
| `VERSION` | `1.0.0`. Bumps are new versions, never silent edits to a shipped kit. |
| `MANIFEST.json` | sha256 + byte size for every content file. Recompute and compare before relying on a copy. |

## The Space as audited (2026-12-07)

- **Surfaces:** one board view (stat tiles — sources, drafts in the
  Writers' Room, drafts cleared and ready to approve, approved, packaged —
  plus the source list and the latest drafts). Exact UI:
  `source/client/src/App.tsx`.
- **Actions (16):** `getStudio`, `addSource`, `getSource`, `checkNow`,
  `updateSource`, `removeSource`, `approveDraft`, `editDraft`,
  `discardDraft`, `queueWritersRoom`, `queuePackage` (member lane);
  `claimNextJob`, `recordCheckResult`, `recordWritersRoomResult`,
  `recordPackageResult`, `recordJobFailure` (executor lane).
- **Data model:** `feed_sources` (feeds, cadence, seen fingerprints) +
  `draft_posts` (feed items, raw + Writers' Room copy, claims gate,
  status, packaged Studio item id) + `jobs` (check / writers_room /
  package, queued → claimed → ready/failed, Design Engine provenance).
  See `SCHEMA.md`. No owner rows, leads, members, or history travel in
  this kit — structure only.
- **Executor:** the Space queues jobs and never fetches or drafts
  anything itself. `addSource` and `checkNow` dispatch the executor
  on the member's tap (instant dispatch); the `feed-to-post-executor`
  backstop cron (30m) sweeps the queue and any source whose
  `nextCheckAt` has passed. See `EXECUTOR.md` — a kit without its
  executor definitions is a dead Space.
- **Design Engine (wired, not prose):** master contract
  `~/workspace/design-engine/DESIGN.md` ("Warm skin — codified
  2026-12-05"), kit `tokens.css` / `components.css` / `PATTERNS.md`.
  Every executor write-back (`recordCheckResult`,
  `recordWritersRoomResult`, `recordPackageResult`) requires a
  `designEngine` provenance object, and the server refuses a write-back
  whose `contractPath` does not name the real contract.
- **Approval gates (server-enforced, not copy):** approval and packaging
  are blocked until a draft is Writers'-Room-cleared with a claims pass
  (the one labelled pre-gate bypass, draft 1 / Social Media Studio
  item 25, is the only exception). Approving never posts; packaging
  files into Social Media Studio only. No auto-post, no auto-approve,
  ever.

## On-ramp

1. Read this README, then `SCHEMA.md` and `EXECUTOR.md`.
2. Muse path: hand your Muse this kit and ask it to rebuild the
   Feed-to-Post Space from `source/` in your account, following
   `EXECUTOR.md` for the executor lane. It opens with an onboarding
   check (your Muse Mail, your account, your unlocks, your offers)
   before building — credentials enter only through the secure entry
   card, never in chat.
3. Non-Muse builder (Agent37, OpenClaw, Claude Code): follow
   `AGENT37-BUILD.md` instead — same Space, built as the equivalent
   app/service on your own instance.
4. Keys: `KEYS.md` — names and routes only. The Space itself holds no
   keys; all fetching and drafting rides your own agent's existing
   connections from the executor side of the queue.

## Kit deviations

- `source/package.json` references the Space SDK by a house-local path
  (`file:/opt/hatch/skills/.../space-sdk.tgz`); the SDK binary does not
  travel in this kit. A Muse rebuild resolves the SDK from the member's
  own Muse runtime; a non-Muse build follows `AGENT37-BUILD.md`, which
  needs no Muse-only primitive.
- `source/` carries text files only: no `app.db`, no `node_modules`, no
  build output (`.space-build*`, `dist/`), no audits or finish-gate
  bundles travel.

## Unverified

- Cold rebuild of this kit in a fresh member account has not been run
  yet — the kit is a verbatim export of the live, Second-Check-approved
  house Space, but a from-scratch rebuild is Unverified until one is
  done and read back.
- Typography rendering of the Space in Cormorant Garamond / DM Sans was
  Not Verified in the Second Check (Google Fonts unreachable in the
  audit sandbox; font tokens verified in code, rendered glyphs not).
