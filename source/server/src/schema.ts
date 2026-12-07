import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const feedSources = sqliteTable("feed_sources", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  url: text("url").notNull(),
  cadence: text("cadence", { enum: ["hourly", "daily", "weekly"] })
    .notNull()
    .default("daily"),
  status: text("status", { enum: ["active", "paused"] })
    .notNull()
    .default("active"),
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
  nextCheckAt: integer("next_check_at", { mode: "timestamp_ms" }),
  itemsSeen: integer("items_seen").notNull().default(0),
  // JSON array of content fingerprints (hashes) already drafted from.
  seenFingerprints: text("seen_fingerprints").notNull().default("[]"),
  lastError: text("last_error"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const draftPosts = sqliteTable("draft_posts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sourceId: integer("source_id")
    .notNull()
    .references(() => feedSources.id),
  itemTitle: text("item_title").notNull(),
  itemUrl: text("item_url").notNull(),
  itemSummary: text("item_summary").notNull().default(""),
  fingerprint: text("fingerprint").notNull(),
  draftCopy: text("draft_copy").notNull(),
  // Writers' Room gate: every draft passes the room before it can be
  // approved. rawCopy preserves the original feed draft for comparison;
  // writersCopy is the room's rewrite (promoted into draftCopy on a
  // claims pass). Drafts packaged before the gate existed are "bypass".
  rawCopy: text("raw_copy"),
  writersCopy: text("writers_copy"),
  writersNotes: text("writers_notes"),
  claimsPass: integer("claims_pass", { mode: "boolean" }),
  writersStatus: text("writers_status", {
    enum: ["pending", "in_room", "cleared", "flagged", "bypass"],
  })
    .notNull()
    .default("pending"),
  writersReviewedAt: integer("writers_reviewed_at", {
    mode: "timestamp_ms",
  }),
  status: text("status", {
    enum: ["draft", "approved", "packaged", "discarded", "failed"],
  })
    .notNull()
    .default("draft"),
  socialMediaStudioItemId: text("social_media_studio_item_id"),
  packageNote: text("package_note"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const jobs = sqliteTable("jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["check", "writers_room", "package"] }).notNull(),
  sourceId: integer("source_id").references(() => feedSources.id),
  draftId: integer("draft_id").references(() => draftPosts.id),
  status: text("status", { enum: ["queued", "claimed", "ready", "failed"] })
    .notNull()
    .default("queued"),
  resultNote: text("result_note"),
  // Design Engine provenance recorded by the executor on every completed
  // job (JSON of the designEngine object — see server/src/actions.ts).
  // Null on jobs recorded before the wiring existed.
  designEngineJson: text("design_engine_json"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  claimedAt: integer("claimed_at", { mode: "timestamp_ms" }),
});
