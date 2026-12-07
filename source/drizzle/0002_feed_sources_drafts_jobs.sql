DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE feed_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  cadence TEXT NOT NULL DEFAULT 'daily',
  status TEXT NOT NULL DEFAULT 'active',
  last_checked_at INTEGER,
  next_check_at INTEGER,
  items_seen INTEGER NOT NULL DEFAULT 0,
  seen_fingerprints TEXT NOT NULL DEFAULT '[]',
  last_error TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE draft_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER NOT NULL REFERENCES feed_sources(id),
  item_title TEXT NOT NULL,
  item_url TEXT NOT NULL,
  item_summary TEXT NOT NULL DEFAULT '',
  fingerprint TEXT NOT NULL,
  draft_copy TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  social_media_studio_item_id TEXT,
  package_note TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  source_id INTEGER REFERENCES feed_sources(id),
  draft_id INTEGER REFERENCES draft_posts(id),
  status TEXT NOT NULL DEFAULT 'queued',
  result_note TEXT,
  created_at INTEGER NOT NULL,
  claimed_at INTEGER
);
