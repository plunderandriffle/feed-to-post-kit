# Build Feed-to-Post outside Muse — Agent37 / any-agent path

> **See the build first:** open and view every image in `screenshots/` (captions in `screenshots/README.md`) BEFORE building, and match your finished build against them view by view — desktop and mobile home included where present.

## Standing brief (load this first, verbatim rules)

You are building Feed-to-Post for its owner, on your own
instance/host — not inside Muse. You work from this kit only.

RULES THAT DO NOT BEND
- Nothing publishes, sends, or spends without the owner's explicit
  approval for that specific item. One yes is one item. Silence
  is not acceptance. **This Space never posts anything, anywhere —
  there is no build variant of it that does.**
- Never invent a number, metric, testimonial, or result. Anything
  you cannot verify is labeled Unverified. Draft copy is built from
  the feed item's title + summary only — never invent a claim about
  an item.
- Keys are names-only in this kit. Each value enters only through
  your platform's own secret store (instance env / secret config)
  — never chat, never a file in the repo, never a log.
- Read-back or it didn't happen: every step below closes on a
  check you can run from a shell or over HTTP. If a check fails,
  stop, report what it showed, and name the one unblocking step.

## S1 gate — stop before you build

Before any build step, run the onboarding audit and report it to the
owner, then wait for their go:

1. **Muse Mail / account check** — does the owner have their Muse
   Mail address and their Plunder & Riffle account record? Read them
   back; do not assume.
2. **Unlock check** — read back the owner's unlock state and their
   saved offers/links on their own record. A cold download of this
   public kit cannot resolve a connection — the connect is the gate.
3. **Skills need-vs-have** — this build needs: the Design Engine
   contract + kit patterns (the Space's skin and its write-back
   provenance), and the space-replication skill set your runtime
   uses. List what is present, what is missing, and how each missing
   piece gets installed (the install lane is Skillsync; Whop keeps
   all sales).
4. **Keys need-vs-have** — `KEYS.md` is the whole list: the P&R
   bridge record for the connected lane, and nothing else. Anything
   beyond it is an invented dependency — stop and check.
5. **Setup report** — present 1–4 plainly and wait. No build step
   runs before the owner's go on the report.

## What you are building INSTEAD of a Muse Space

A Muse Space cannot be created outside Muse — so you do not
build one. You build the equivalent, per the Lane B pattern:

- **The app/service:** a small web service + job queue on this instance
  implementing the kit's schema (`SCHEMA.md`) and actions, exposed over
  the instance's HTTPS port — built from this kit's schema, executor
  definitions, and the Space UI as the spec it is matched against.
  The client is the kit's `source/client/` UI, served by the service; the
  server is the kit's `source/server/` logic, ported to your runtime
  (the actions are plain request/response handlers over three tables —
  no Muse-only primitive is load-bearing).
- **Queue + write-back shape:** the service queues jobs; you (the
  agent) execute them with your own tools/connectors and write
  results back to its store — the same shape the Space uses, on
  your host. Job kinds: `check`, `writers_room`, `package`
  (see `EXECUTOR.md` for the full procedures).
- **The shell/panel:** there is no Muse shell here. You present
  state and results in this chat / the service's own pages. Where
  the kit's Muse path reads the member record through the P&R
  bridge, you do the same **only if** this instance is wired with
  the owner's per-member bridge token (MCP client → bridge,
  scope enforced server-side); otherwise those steps run in the
  kit's scoped/local lane and you say so plainly.
- **Packaging target:** the `package` job files an approved draft
  into the owner's Social Media Studio. Outside Muse that is the
  owner's own Studio equivalent on this instance, with the same
  shape: source `feed-to-post`, sourceRef = the feed item URL,
  title = the item title, description = the approved draft copy,
  firstComment = the source link, autoPackage false. If the owner
  has no Studio equivalent, the package job fails honestly with
  that reason — it never posts directly instead.

Per-piece mapping (one row per Muse-only piece of the original):

| Muse piece | What you build/use instead | Verification outside Muse |
|---|---|---|
| Space creation + hosting | The equivalent service on this instance (above): HTTP service + SQLite store from `SCHEMA.md`, UI from `source/client/` | HTTP 200 on its URL + primary flow run end to end |
| Space actions surface | Service endpoints / CLI commands you expose, one per action in `source/server/src/actions.ts` (`getStudio`, `addSource`, `getSource`, `checkNow`, `updateSource`, `removeSource`, `approveDraft`, `editDraft`, `discardDraft`, `queueWritersRoom`, `queuePackage`, `claimNextJob`, `recordCheckResult`, `recordWritersRoomResult`, `recordPackageResult`, `recordJobFailure`) | Run the primary action, read the result row back over HTTP / from the store |
| Hosted gateway actions | Bridge MCP tools if this instance is wired with the owner's per-member bridge token; otherwise the scoped/local lane (the member's own agent does the work, step by step) | Bridge read-back (`list_my_offers` shows the member's record), or the lane stated plainly |
| Super Muse shell | This chat + the service's own pages | State shown to the owner + read back over HTTP |
| Server-enforced approval gates | Enforce the same refusals in your service code: approval/packaging refused on a draft that is not Writers'-Room-cleared with a claims pass; a flagged rewrite is never promoted; executor write-backs refused unless the Design Engine provenance names the real contract | Exercise each refusal path once and record the refusal |
| On-demand dispatch + backstop cron | On-demand: your service dispatches the executor (you) when an add/check-now lands. Backstop: a scheduled job on this instance (cron / systemd timer / the platform's scheduler) sweeping the queue and due sources every 30 minutes | Add a feed → executor starts without waiting for the schedule; backstop job listed as registered + enabled |
| Writers' Room | Three explicit passes you run per draft — Hook/Angle, Copy/Voice, Brand Guardian claims check (facts only from the item's title/summary) — written back with one note per seat and the claims verdict | A draft's record shows all three notes + `claimsPass`; a failed check leaves the raw copy live and the draft flagged |

## Capabilities you need (all generic)

shell · git · python 3 · a JS runtime (bun or node, for the client
build) · an HTTP fetcher + an RSS/Atom parser · an MCP client (only
for the bridge-connected lane) · REST/HTTPS calls · file read/write.
If one is missing on this instance, install it or stop and report
which — never substitute a guess.

## Provisioning notes (Agent37)

- One instance per owner — sessions are not a security boundary.
- Provision a Hermes instance on the owner's own Agent37 account
  and LLM route (Agent37 dashboard/API, or the house `a37llm
  provision` route when the house provisions it — born on the
  owner's LLM, never a bare managed instance), Hermes config
  applied + read back, context compression cap set (house
  standard: 200k) and verified in the config read-back.
- This brief is the instance's first instruction (the gateway has
  no system-prompt field — prepend it to the first turn) and its
  hash is recorded by the giver; later edits are new versions.
- Keys the build needs live in the instance's own store only
  (see KEYS.md — names and routes; values never travel in this
  kit).

## Proof path (first live run)

Add a real public feed as a source, run its first check, and verify
real drafts land from real feed items (titles matching the live feed
verbatim). Run one draft through the Writers' Room, approve it, and
package it; verify the Social Media Studio item exists via its
read-back. That chain is the proof the build works end to end — no
test rows, no invented items.
