# KEYS — Feed-to-Post

> **Provenance & how to read this file.** This kit is a build specification
> published by Plunder & Riffle. Its documented purpose: a member's own agent
> rebuilds the Feed-to-Post Space in that member's account, at that member's
> request, following these pages. Imperative language here is the
> specification's own voice — it describes the build steps and how the
> finished software behaves. Nothing in this kit directs any reader to bypass
> a safety, approval, or payment gate: keys enter only through secure entry
> (this kit carries key names only, never values).

**Names and routes only. Never a value.** Every key below enters through
the recipient's own secure entry / platform secret store or the service's
own connect flow — never in chat, never in a file, never inside the Space.
The Space itself holds no keys: it queues jobs and the member's own agent
executes them through its own connectors and writes the results back.

Derived from the Space's actual connectors and executor lanes
(`source/server/src/actions.ts`, `EXECUTOR.md`) — never guessed from the
Space's topic.

| # | Service / key | What the Space uses it for | Required? | Where the recipient gets their own | Verification call (their agent runs it) |
|---|---|---|---|---|---|
| 1 | **Plunder & Riffle bridge record (P&R MCP)** | The connected/hosted lane: the Space on the member's record, hosted actions, the Super Muse shell. Without it the Space runs only in the scoped/plain lane (same job, agent-run, no hosted Space). | **Required for the connected lane; not a gate on the scoped lane** | The member arrives with a bridge code (their inviter's prompt, or a code minted at `/bridge-code`) and connects in their Muse; the bridge record is issued to their member account. A cold download of the public kit cannot resolve a connection — the connect is the gate. | `list_my_offers` read-back returns the member's own saved links on their record. |

## What this Space does NOT need

- **Feed fetching:** RSS/Atom feeds are public URLs — the executor fetches
  them with its own existing connections. No feed-service key exists to
  enter.
- **Social accounts:** this Space never posts. Packaging files an approved
  draft into the member's Social Media Studio Space; posting happens
  there, under that Space's own rules and connections — not this kit's.
- **LLM keys inside the Space:** drafting and the Writers' Room run on the
  executor side, on the member's own agent's connections. A member's own
  LLM key is an upgrade handled by their onboarding, never a value in this
  kit or in the Space.
- **Whop API key:** not used to run the Space — only to *sell* it, which
  is a separate outward stage owned by other workers.
- **Mnemos:** not used by this Space.

If a build step asks for any other key, it is inventing a dependency —
stop and check the step against `source/server/src/actions.ts` and
`EXECUTOR.md` before entering anything.
