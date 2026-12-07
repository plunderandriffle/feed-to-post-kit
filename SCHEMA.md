# SCHEMA — Feed-to-Post

Structure only — no rows travel in this kit. The live Space's rows (the
house sources and drafts, including the Huginn proof run) stay with the
owner. A rebuild starts from empty tables.

Source of truth: `source/server/src/schema.ts` + `source/drizzle/0001`–`0004`.
Apply the migrations in order; the field shapes below are the Drizzle
definitions restated for the builder.

## `feed_sources`

One row per watched feed, created by `addSource`.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK AUTOINCREMENT | |
| `name` | TEXT NOT NULL | Member-given name for the feed. |
| `url` | TEXT NOT NULL | The pasted RSS/Atom feed URL (an HTML page URL is resolved via feed autodiscovery by the executor; no feed found = the check job fails with that reason). |
| `cadence` | TEXT NOT NULL, default `'daily'` | `hourly` \| `daily` \| `weekly`. |
| `status` | TEXT NOT NULL, default `'active'` | `active` \| `paused`. |
| `last_checked_at` | INTEGER (ms timestamp, nullable) | |
| `next_check_at` | INTEGER (ms timestamp, nullable) | Set from the cadence at each check; the backstop sweep queues a check when it passes. |
| `items_seen` | INTEGER NOT NULL, default 0 | Count of feed items seen. |
| `seen_fingerprints` | TEXT NOT NULL, default `'[]'` | JSON array of content fingerprints already drafted from. Dedup is law: a fingerprint already seen never produces a second draft. Fingerprint = hash of the item guid (or URL when no guid) + title. |
| `last_error` | TEXT (nullable) | The real reason of the last failed check, surfaced in the UI. |
| `created_at` | INTEGER NOT NULL (ms timestamp) | |

## `draft_posts`

One row per drafted feed item, created by the executor's
`recordCheckResult`.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK AUTOINCREMENT | |
| `source_id` | INTEGER NOT NULL | FK to `feed_sources.id`. |
| `item_title` | TEXT NOT NULL | The feed item's title, verbatim. |
| `item_url` | TEXT NOT NULL | The feed item's link. Rides as the first comment on packaging; stays out of the post body. |
| `item_summary` | TEXT NOT NULL, default `''` | The feed item's summary — with the title, the only factual source the Writers' Room may use. |
| `fingerprint` | TEXT NOT NULL | The dedup fingerprint (see `feed_sources.seen_fingerprints`). |
| `draft_copy` | TEXT NOT NULL | The live copy: the raw draft until a Writers' Room claims pass promotes `writers_copy` into it. |
| `raw_copy` | TEXT (nullable) — migration 0003 | The original feed draft, preserved for comparison. |
| `writers_copy` | TEXT (nullable) — migration 0003 | The Writers' Room rewrite. |
| `writers_notes` | TEXT (nullable) — migration 0003 | One note per Writers' Room seat (Hook/Angle, Copy/Voice, Brand Guardian). |
| `claims_pass` | INTEGER (boolean, nullable) — migration 0003 | The Brand Guardian claims verdict. |
| `writers_status` | TEXT NOT NULL, default `'pending'` — migration 0003 | `pending` → `in_room` → `cleared` \| `flagged`; `bypass` = the one labelled pre-gate draft (packaged before the gate existed). Approval/packaging are blocked server-side unless `cleared` (or the labelled `bypass`). |
| `writers_reviewed_at` | INTEGER (ms timestamp, nullable) — migration 0003 | |
| `status` | TEXT NOT NULL, default `'draft'` | `draft` → `approved` → `packaged`; also `discarded`, `failed`. |
| `social_media_studio_item_id` | TEXT (nullable) | The Social Media Studio item id created by packaging (a string — the Studio's `receiveitem` returns it and `recordPackageResult` takes it as a string). |
| `package_note` | TEXT (nullable) | The packaging outcome note. |
| `created_at` | INTEGER NOT NULL (ms timestamp) | |

## `jobs`

One row per executor job. The Space queues; the executor claims, works,
and writes back.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK AUTOINCREMENT | |
| `kind` | TEXT NOT NULL | `check` \| `writers_room` \| `package`. |
| `source_id` | INTEGER (nullable) | FK to `feed_sources.id`. |
| `draft_id` | INTEGER (nullable) | FK to `draft_posts.id`. |
| `status` | TEXT NOT NULL, default `'queued'` | `queued` → `claimed` → `ready` / `failed`. |
| `result_note` | TEXT (nullable) | The job's outcome note, surfaced in the UI. |
| `design_engine_json` | TEXT (nullable) — migration 0004 | JSON of the executor's Design Engine provenance object (`contractPath`, `contractVersion`, `tradeSheet`, `palette`, `displayType`, `bodyType`, `critiqueNotes`). Required on every executor write-back; the server refuses a write-back whose `contractPath` does not name the real Design Engine contract. Null on jobs recorded before the wiring existed — honest, never fabricated. |
| `created_at` | INTEGER NOT NULL (ms timestamp) | |
| `claimed_at` | INTEGER (ms timestamp, nullable) | |

## Seed data

**None.** A fresh install starts with empty tables. The house Space's
Huginn proof run (1 source, 10 drafts, 1 packaged into Social Media
Studio as item 25) is the *proof* the design works, not seed data — it
is not copied into the kit, and no member row, lead, or history ever
travels.
