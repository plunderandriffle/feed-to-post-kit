# Feed-to-Post — executor

The Space (`feed-to-post`) never fetches or drafts anything itself.
It queues Jobs; the executor works the queue on this VM, under Muse's
existing connections. Two doors work the same queue:

- **On-demand dispatch** — `addSource` and `checkNow` dispatch a task
  inside the call (spawnTask pattern, same as
  virtual-influencer-studio's createCharacter), so work starts on
  the member's tap.
- **Backstop cron** — `feed-to-post-executor` (interval 30m, owner
  `space:feed-to-post`) sweeps for queued jobs and for sources whose
  `nextCheckAt` has passed.

## Each run

1. Claim the oldest queued job via the Space's `claimNextJob` action
   (slug `feed-to-post`). If it returns no job, do the cadence sweep
   (step 4). Work one job to a write-back before claiming the next.
2. Work by kind:
   - **check** — read the source via `getSource`. Fetch the source
     URL and parse the feed (RSS/Atom). If the URL is an HTML page,
     follow its feed autodiscovery link (`<link rel="alternate"
     type="application/rss+xml">`); if no feed is found, fail the
     job with that exact reason and mark it on the source — do not
     invent items. For each item whose fingerprint is not already in
     the source's seen set, draft ONE raw social post from the item's
     title + summary + link: plain, no invented claims about the
     item, the source link in the raw draft. Fingerprint = hash of
     the item guid (or URL when no guid) + title. Write back with
     `recordCheckResult`: the new drafts (fingerprint, itemTitle,
     itemUrl, itemSummary, draftCopy), itemsFound, newItems,
     draftsCreated, lastCheckedAt. The Space auto-queues a
     Writers' Room job for each new draft — a raw draft is NOT
     approvable. A check that finds only already-seen items is a
     success with 0 new drafts, not a failure.
   - **writers_room** — (Dave's order 2026-12-06: feed-to-posts go
     through a writers room first) read the draft via `getSource`.
     Run the three seats: (1) Hook/Angle — lead with why it matters,
     not the version number / raw headline; (2) Copy/Voice — plain,
     in the member's voice as Muse knows it, tight; (3) Brand
     Guardian claims check — every factual claim must be in the
     feed item's title/summary, no invented claims or metrics.
     The source link stays OUT of the rewritten body (it rides as
     the first comment on packaging). Write back with
     `recordWritersRoomResult` {jobId, writersCopy, writersNotes
     (one note per seat), claimsPass}. A claims pass promotes the
     rewrite to the draft's live copy and clears it for member
     approval; a failed claims check flags the draft and keeps the
     raw copy live — never promote a flagged rewrite.
   - **package** — read the draft via `getSource` (the draft carries
     its source + item URL). The draft must be approved AND
     Writers'-Room-cleared (claims pass, or the labelled pre-gate
     bypass) — an unapproved or uncleared draft is a failed job
     with that reason, never a quiet skip. File it into the Social Media Studio Space via its
     `receiveitem` action (slug `social-media-studio`): source
     `feed-to-post`, sourceRef = the feed item URL, title = the item
     title, description = the approved draft copy, firstComment =
     the source link, autoPackage false. Then `recordPackageResult`
     with the created Social Media Studio item id and the outcome.
     Posting itself stays in Social Media Studio — the member picks
     profile/platforms and approves the post there. **This lane
     never posts anything, anywhere.**
3. On failure at any step: `recordJobFailure` with the real reason.
   Never invent feed items, drafts, or costs.
4. **Cadence sweep (backstop runs)** — after the queue drains, read
   `getStudio`; for every ACTIVE source whose `nextCheckAt` has
   passed, queue a check job (one queued check per source at a
   time — dedupe, never double-queue). This is the product, not an
   accident: the member set the watch once per source with a
   cadence (addSource = the opt-in); watching + drafting run
   unattended, and only outbound actions need approval. This is the
   deliberate difference from Virtual Influencer Studio, whose
   cadence is reminder-only because a clip is a fresh render the
   member queues each time.
5. Transient-error retry: on a transient Space-worker error, wait
   ~60 seconds and retry up to 3×; a recovered call counts as
   success. Never blindly retry a write whose outcome is unknown —
   read back first (`getStudio` / `getSource`).

## Design Engine provenance (added 2026-12-07, Second Check fix)

This Space is built and skinned under the P&R master Design Engine
contract. Every executor write-back (`recordCheckResult`,
`recordWritersRoomResult`, `recordPackageResult`) REQUIRES a
`designEngine` provenance object — the server refuses a write-back
whose `contractPath` does not name the real contract file. This
mirrors the Award-Level Website Rebuild wiring.

At the start of any run that will write back, actually READ the
contract and kit files (never from memory):

- Master contract: `~/workspace/design-engine/DESIGN.md`
  (warm skin — codified 2026-12-05)
- Kit: `~/workspace/design-engine/kit/tokens.css`,
  `~/workspace/design-engine/kit/components.css`,
  `~/workspace/design-engine/kit/PATTERNS.md`

Then include in the write-back:

```json
"designEngine": {
  "contractPath": "~/workspace/design-engine/DESIGN.md",
  "contractVersion": "Warm skin — codified 2026-12-05",
  "tradeSheet": "",
  "palette": [
    {"token": "Paper", "hex": "#FBFAF7", "role": "Canvas — warm paper (--bg)"},
    {"token": "Ink", "hex": "#1E2B24", "role": "Primary text (--text)"},
    {"token": "Green", "hex": "#234434", "role": "THE accent — headings, primary actions, links (--accent); also Focus ring (--color-focus, 2px, offset 3px)"},
    {"token": "Green Deep", "hex": "#16281F", "role": "Hero / closing bands, button hover"},
    {"token": "Muted", "hex": "#5F6D63", "role": "Secondary text, captions (--dim)"},
    {"token": "Border", "hex": "#E3DED2", "role": "Warm hairlines (--border)"},
    {"token": "Accent Pale", "hex": "#E7EFE4", "role": "Chip / badge fill (--accent-soft)"},
    {"token": "Danger", "hex": "#C0392B", "role": "Errors / destructive only (--danger)"}
  ],
  "displayType": "Cormorant Garamond",
  "bodyType": "DM Sans",
  "critiqueNotes": "<two-pass record for this Space: Pass 1 — skin planned from the master contract tokens above (Spaces row: preview/approval cards, live stat tiles). Pass 2 — critique against the contract's banned defaults: no retired Ink skin, no gradients/glow, one accent (Green) only; Second Check fix run 2026-12-07 reconciled theme.css to the contract hexes (Ink text, Muted, Border, Accent Pale, Danger), added the kit focus-visible rule, and raised all 11px text to the 12px scale floor. App.tsx component tint hexes are pre-existing tints of the same Green/Danger hues, not new accents.>"
}
```

`tradeSheet` is empty by design: this is a P&R Space, so the master
contract governs directly (trade sheets are for Website Sniper
client sites). If the Space's skin ever diverges from the contract,
the divergence and its reason go in `critiqueNotes` — never silently.

## Hard rules

- No keys, endpoints, or secrets ever enter the Space. All fetching
  and drafting rides Muse's existing connections from this side of
  the queue.
- Approval-gated by design: raw drafts go through the Writers'
  Room first (Dave, 2026-12-06) — approval and packaging are
  blocked server-side until a draft is cleared with a claims pass
  (the one labelled pre-gate bypass, draft 1 / SMS item 25, is the
  only exception). Drafts are drafts until the member approves;
  approving never posts; packaging files into Social Media Studio
  only. No auto-post, no auto-approve, ever.
- Dedup is law: a fingerprint already seen never produces a second
  draft. If the fingerprint scheme ever collides, fail the job
  saying so rather than double-drafting.
- Nothing publishes, posts, or sends from this lane. Ever.

## Proof path (first live run) — DONE 2026-12-06

Add the Huginn releases feed as a real source (name "Huginn
releases", url the repo's releases Atom feed, cadence daily), run
its first check, and verify real drafts land from real release
items. Approve one draft and package it; verify the Social Media
Studio item exists via its listStudio read-back. That chain is the
proof the Space works end to end — no test rows, no invented items.

**Proof result (2026-12-06 ~15:20 ET):** source 1, check job 1
ready — "Checked: 10 item(s) in feed, 10 new, 10 draft(s) stored."
All 10 titles match the live Atom feed verbatim (v2026.10.24–
v2026.11.30); the v2026.11.30 draft's summary was spot-checked
against the feed content (Set-Cookie strip + CSRF-protected OAuth
POST — matches). nextCheckAt exactly +1 day. Draft 1 approved →
package job 2 → filed into Social Media Studio as item 25
(source feed-to-post, sourceRef = release URL, description =
approved copy, firstComment = source link, stage packaging,
autoPost false — nothing posted). Git Search #119 is space-live.

**Known integration wrinkle (observed, not fixed):**
`receiveitem` auto-queued 3 video-packaging agent jobs on the
text item (thumbnail 112, title 113, caption 114) even with
autoPackage false — the Studio's receipt packaging pass runs for
every received item. Those jobs are video-shaped and may fail or
produce irrelevant output for a text draft; they were left queued
for the Studio's own executor to handle honestly. If this becomes
noise, the follow-up belongs on the Social Media Studio side (a
text-item path, or honoring autoPackage false on receiveitem) —
do not work around it from this lane. Also note:
`recordPackageResult` takes socialMediaStudioItemId as a STRING
(a number is rejected).
