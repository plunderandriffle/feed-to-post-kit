// Actions for Feed-to-Post.
//
// The Space itself never fetches a feed, drafts a post, or posts anything.
// It queues Jobs; the executor (Muse, on this VM, under Muse's existing
// connections — dispatched on-demand via spawnTask inside addSource /
// checkNow / queueWritersRoom / queuePackage) works the queue and writes
// results back through the record* actions.
//
// Pipeline: feed item → raw draft → WRITERS' ROOM → member approval →
// package into Social Media Studio. No draft may be approved or packaged
// until it has cleared the Writers' Room (three seats: Hook/Angle,
// Copy/Voice, Brand Guardian claims check). The room's output is a
// rewritten post copy + writers notes + a claims-pass flag; the original
// raw draft stays on the record for comparison, and the source link
// stays OUT of the post body — it rides as the first comment on
// packaging. Drafts packaged before the gate existed carry
// writersStatus "bypass" and are labelled as such, never rewritten.
// Approving a cleared draft never posts anything, and filing an approved
// draft into Social Media Studio never posts either — posting stays in
// Social Media Studio, where the member picks the profile/platforms and
// approves the post.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq, inArray } from "drizzle-orm";
import * as schema from "./schema";

// ---------------------------------------------------------------------------
// Shared shapes
// ---------------------------------------------------------------------------

const cadenceEnum = z.enum(["hourly", "daily", "weekly"]);

const writersStatusEnum = z.enum([
  "pending",
  "in_room",
  "cleared",
  "flagged",
  "bypass",
]);

const sourceShape = z.object({
  id: z.number(),
  name: z.string(),
  url: z.string(),
  cadence: cadenceEnum,
  status: z.enum(["active", "paused"]),
  lastCheckedAt: z.string().nullable(),
  nextCheckAt: z.string().nullable(),
  itemsSeen: z.number(),
  lastError: z.string().nullable(),
  draftCount: z.number(),
  pendingCount: z.number(),
  writersPendingCount: z.number(),
  writersClearedCount: z.number(),
  createdAt: z.string(),
});

const draftShape = z.object({
  id: z.number(),
  sourceId: z.number(),
  sourceName: z.string(),
  itemTitle: z.string(),
  itemUrl: z.string(),
  itemSummary: z.string(),
  fingerprint: z.string(),
  draftCopy: z.string(),
  rawCopy: z.string().nullable(),
  writersCopy: z.string().nullable(),
  writersNotes: z.string().nullable(),
  claimsPass: z.boolean().nullable(),
  writersStatus: writersStatusEnum,
  writersReviewedAt: z.string().nullable(),
  status: z.enum(["draft", "approved", "packaged", "discarded", "failed"]),
  socialMediaStudioItemId: z.string().nullable(),
  packageNote: z.string().nullable(),
  createdAt: z.string(),
});

// ---------------------------------------------------------------------------
// Design Engine provenance — mirrors the Award-Level Website Rebuild Space.
// Every executor write-back (recordCheckResult / recordWritersRoomResult /
// recordPackageResult) must carry the Design Engine record of the master
// contract it worked under, and the server refuses any contractPath that
// does not name the real contract file. Stored as JSON on the job row and
// exposed parsed on every job record via getStudio / getSource.
// ---------------------------------------------------------------------------

const DESIGN_ENGINE_CONTRACT_PATH = "~/workspace/design-engine/DESIGN.md";

const designTokenShape = z.object({
  token: z.string().min(1).max(80),
  hex: z.string().min(1).max(20),
  role: z.string().max(300).default(""),
});

const designEngineShape = z.object({
  contractPath: z.string().min(1).max(300),
  contractVersion: z.string().min(1).max(200),
  tradeSheet: z.string().max(300).default(""),
  palette: z.array(designTokenShape).min(1).max(24),
  displayType: z.string().max(200).default(""),
  bodyType: z.string().max(200).default(""),
  critiqueNotes: z.string().min(1).max(4000),
});

type DesignEngine = z.infer<typeof designEngineShape>;

function checkContractPath(contractPath: string): void {
  if (
    !contractPath.includes("design-engine") ||
    !contractPath.endsWith("DESIGN.md")
  ) {
    throw new Error(
      `Design Engine provenance refused: contractPath must name the real master contract you actually read (${DESIGN_ENGINE_CONTRACT_PATH}).`,
    );
  }
}

function parseDesignEngine(raw: string | null): DesignEngine | null {
  if (!raw) return null;
  try {
    const parsed = designEngineShape.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const jobShape = z.object({
  id: z.number(),
  kind: z.enum(["check", "writers_room", "package"]),
  sourceId: z.number().nullable(),
  draftId: z.number().nullable(),
  status: z.enum(["queued", "claimed", "ready", "failed"]),
  resultNote: z.string().nullable(),
  designEngine: designEngineShape.nullable(),
  createdAt: z.string(),
});

type SourceRow = typeof schema.feedSources.$inferSelect;
type DraftRow = typeof schema.draftPosts.$inferSelect;
type JobRow = typeof schema.jobs.$inferSelect;

function sourceOut(
  row: SourceRow,
  drafts: DraftRow[],
): z.infer<typeof sourceShape> {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    cadence: row.cadence,
    status: row.status,
    lastCheckedAt: row.lastCheckedAt ? row.lastCheckedAt.toISOString() : null,
    nextCheckAt: row.nextCheckAt ? row.nextCheckAt.toISOString() : null,
    itemsSeen: row.itemsSeen,
    lastError: row.lastError,
    draftCount: drafts.length,
    pendingCount: drafts.filter(
      (d) => d.status === "draft" && d.writersStatus === "cleared",
    ).length,
    writersPendingCount: drafts.filter(
      (d) =>
        d.status === "draft" &&
        (d.writersStatus === "pending" ||
          d.writersStatus === "in_room" ||
          d.writersStatus === "flagged"),
    ).length,
    writersClearedCount: drafts.filter(
      (d) => d.status === "draft" && d.writersStatus === "cleared",
    ).length,
    createdAt: row.createdAt.toISOString(),
  };
}

function draftOut(
  row: DraftRow,
  sourceName: string,
): z.infer<typeof draftShape> {
  return {
    id: row.id,
    sourceId: row.sourceId,
    sourceName,
    itemTitle: row.itemTitle,
    itemUrl: row.itemUrl,
    itemSummary: row.itemSummary,
    fingerprint: row.fingerprint,
    draftCopy: row.draftCopy,
    rawCopy: row.rawCopy,
    writersCopy: row.writersCopy,
    writersNotes: row.writersNotes,
    claimsPass: row.claimsPass,
    writersStatus: row.writersStatus,
    writersReviewedAt: row.writersReviewedAt
      ? row.writersReviewedAt.toISOString()
      : null,
    status: row.status,
    socialMediaStudioItemId: row.socialMediaStudioItemId,
    packageNote: row.packageNote,
    createdAt: row.createdAt.toISOString(),
  };
}

function jobOut(row: JobRow): z.infer<typeof jobShape> {
  return {
    id: row.id,
    kind: row.kind,
    sourceId: row.sourceId,
    draftId: row.draftId,
    status: row.status,
    resultNote: row.resultNote,
    designEngine: parseDesignEngine(row.designEngineJson),
    createdAt: row.createdAt.toISOString(),
  };
}

function nextCheckFrom(from: Date, cadence: "hourly" | "daily" | "weekly"): Date {
  const d = new Date(from);
  if (cadence === "hourly") d.setHours(d.getHours() + 1);
  else if (cadence === "weekly") d.setDate(d.getDate() + 7);
  else d.setDate(d.getDate() + 1);
  return d;
}

function parseFingerprints(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === "string");
  } catch {
    return [];
  }
}

function validateFeedUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error(
      "That doesn't look like a URL. Paste the full feed address, starting with https://",
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Feed URLs must start with http:// or https:// — this one uses "${parsed.protocol}".`,
    );
  }
  if (!parsed.hostname.includes(".")) {
    throw new Error(
      `"${parsed.hostname}" doesn't look like a complete host name. Check the URL and try again.`,
    );
  }
  return parsed.toString();
}

// ---------------------------------------------------------------------------
// Executor dispatch — on-demand, inside the creating call (house pattern).
// The dispatched task follows the executor contract in its prompt and
// writes back through this Space's record* actions. Dispatch is
// best-effort: the job row stays queued if the dispatch fails.
// ---------------------------------------------------------------------------

const RUNBOOK_POINTER =
  "Follow the executor runbook at ~/workspace/feed-to-post/executor/README.md exactly — it is the full procedure (claim oldest-first, fetch + dedupe + draft, package into Social Media Studio, cadence sweep, retry rules, hard rules). Work quietly; send no chat report.";

const EXECUTOR_CONTRACT = [
  "EXECUTOR CONTRACT — follow it exactly:",
  "0. DESIGN ENGINE PROVENANCE (mandatory on every record* write-back): this Space's board is built from the P&R master Design Engine contract — read ~/workspace/design-engine/DESIGN.md (warm skin, codified 2026-12-05) and the kit files ~/workspace/design-engine/kit/tokens.css, ~/workspace/design-engine/kit/components.css, ~/workspace/design-engine/kit/PATTERNS.md before you start. Every recordCheckResult, recordWritersRoomResult, and recordPackageResult call must include designEngine: { contractPath: \"~/workspace/design-engine/DESIGN.md\", contractVersion: \"<the contract's codification line you read, e.g. Warm skin — codified 2026-12-05>\", tradeSheet: \"\" (no trade sheet covers this Space — it uses the master contract directly), palette: [{ token: \"<token name>\", hex: \"<hex>\", role: \"<role>\" }, ...] (the contract palette the board is built from), displayType: \"Cormorant Garamond\", bodyType: \"DM Sans\", critiqueNotes: \"<your two-pass critique record for this run: Pass 1 the plan from the contract, Pass 2 what the critique changed and why>\" }. The server refuses a write-back whose contractPath does not name the real contract file.",
  "1. Claim work with claimNextJob (FIFO, oldest first). If it returns null, stop quietly.",
  "2. CHECK job: fetch the source URL (read it with getSource first). Parse it as RSS or Atom. If the URL returns an HTML page, look for its feed autodiscovery link (link rel=\"alternate\" type=\"application/rss+xml\" or application/atom+xml) and fetch that feed instead. If no feed can be found, call recordJobFailure with the exact reason (e.g. \"No RSS or Atom feed found at this URL, and the page has no feed autodiscovery link.\") and stop.",
  "3. For each feed item, compute its fingerprint as a hash of the item's guid (or URL) plus its title. Skip items whose fingerprint is already in the source's seenFingerprints (getSource returns them). For each NEW item, draft ONE raw social post from the item's title + summary/link: plain copy in the member's voice as you know it, no invented claims about the item. This is the RAW draft — it is not final and cannot be approved; every raw draft goes through the Writers' Room next.",
  "4. Write back with recordCheckResult: pass itemsFound (total items in the feed), newItems, draftsCreated, lastCheckedAt (now, ISO), the drafts array (fingerprint, itemTitle, itemUrl, itemSummary, draftCopy) for every new item, and the designEngine provenance object from step 0. recordCheckResult automatically queues a Writers' Room job for each new draft. Never auto-post. Never auto-approve.",
  "5. WRITERS' ROOM job: read the draft with getSource (it carries the item title, summary, URL, and the raw draft copy). Run all three seats over the RAW draft, in order: (a) Hook/Angle writer — lead with why it matters, not the version number or headline restated; (b) Copy/Voice editor — plain, in the member's voice, tight, no filler; (c) Brand Guardian / claims check — every factual claim in the rewrite must come from the feed item's title/summary; no invented claims, no invented metrics, no invented quotes. Framing and opinion are allowed; facts are not invented. Keep the source link OUT of the rewritten post body — it rides as the first comment on packaging. Then call recordWritersRoomResult with jobId, writersCopy (the full rewritten post), writersNotes (one short note per seat: what the hook/angle changed, what the copy edit tightened, what the claims check verified), claimsPass (true only if every factual claim in writersCopy is supported by the feed item), and the designEngine provenance object from step 0. If claimsPass is false, the draft is flagged, NOT cleared — say exactly which claim failed in writersNotes.",
  "6. PACKAGE job: read the draft with getSource. The draft must be approved AND Writers'-Room-cleared (or a labelled pre-gate bypass) — anything else is a failed job with that reason. File it into the Social Media Studio Space via artifact.invoke_action with slug \"social-media-studio\", action \"receiveitem\", args { source: \"feed-to-post\", sourceRef: the feed item URL, title: the item title, description: the approved draft copy, firstComment: the source link, autoPackage: false }. Then call recordPackageResult with the created item id, the outcome, and the designEngine provenance object from step 0. If receiveitem fails, call recordJobFailure with the real reason. This lane never posts anything, anywhere.",
  "7. On any other failure, call recordJobFailure with the real reason. Work quietly; send no chat report.",
].join("\n");

async function dispatchExecutor(
  ctx: Ctx,
  expectsAction: string,
  focus: string,
): Promise<boolean> {
  try {
    const result = await ctx.agent.spawnTask(
      [
        `You are the executor for the Feed-to-Post Space (slug: feed-to-post). ${focus}`,
        RUNBOOK_POINTER,
        EXECUTOR_CONTRACT,
        `Use artifact.invoke_action with slug "feed-to-post" for every Feed-to-Post call (claimNextJob, getSource, recordCheckResult, recordPackageResult, recordJobFailure).`,
      ].join("\n\n"),
      { expectsAction, dedupeKey: "feed-to-post-executor" },
    );
    return result.ok;
  } catch {
    return false;
  }
}

const okResponse = z.object({ ok: z.literal(true) });

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export const Actions = {
  getStudio: defineAction({
    description:
      "Returns the Feed-to-Post board: stat tiles (sources, drafts in the Writers' Room, drafts cleared and ready to approve, approved, packaged) plus every source with draft counts, the latest drafts, and the most recent jobs — each job carrying its parsed Design Engine provenance (null on jobs recorded before the wiring).",
    request: z.object({}),
    response: z.object({
      stats: z.object({
        sources: z.number(),
        activeSources: z.number(),
        writersRoom: z.number(),
        draftsReady: z.number(),
        approved: z.number(),
        packaged: z.number(),
        queuedJobs: z.number(),
      }),
      sources: z.array(sourceShape),
      latestDrafts: z.array(draftShape),
      recentJobs: z.array(jobShape),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const sources = await db
        .select()
        .from(schema.feedSources)
        .orderBy(desc(schema.feedSources.id));
      const allDrafts = sources.length
        ? await db
            .select()
            .from(schema.draftPosts)
            .where(
              inArray(
                schema.draftPosts.sourceId,
                sources.map((s) => s.id),
              ),
            )
            .orderBy(desc(schema.draftPosts.id))
        : [];
      const queued = await db
        .select()
        .from(schema.jobs)
        .where(eq(schema.jobs.status, "queued"));
      const recentJobRows = await db
        .select()
        .from(schema.jobs)
        .orderBy(desc(schema.jobs.id))
        .limit(20);
      const nameById = new Map(sources.map((s) => [s.id, s.name]));
      return {
        stats: {
          sources: sources.length,
          activeSources: sources.filter((s) => s.status === "active").length,
          writersRoom: allDrafts.filter(
            (d) =>
              d.status === "draft" &&
              (d.writersStatus === "pending" ||
                d.writersStatus === "in_room" ||
                d.writersStatus === "flagged"),
          ).length,
          draftsReady: allDrafts.filter(
            (d) => d.status === "draft" && d.writersStatus === "cleared",
          ).length,
          approved: allDrafts.filter((d) => d.status === "approved").length,
          packaged: allDrafts.filter((d) => d.status === "packaged").length,
          queuedJobs: queued.length,
        },
        sources: sources.map((s) =>
          sourceOut(
            s,
            allDrafts.filter((d) => d.sourceId === s.id),
          ),
        ),
        latestDrafts: allDrafts
          .slice(0, 30)
          .map((d) => draftOut(d, nameById.get(d.sourceId) ?? "Feed")),
        recentJobs: recentJobRows.map(jobOut),
      };
    },
  }),

  addSource: defineAction({
    description:
      "Adds a feed source from a pasted URL, queues its first check job, and dispatches the executor immediately. Refuses a malformed URL with the reason.",
    request: z.object({
      url: z.string().trim().min(1).max(2000),
      name: z.string().trim().max(120).default(""),
      cadence: cadenceEnum.default("daily"),
    }),
    response: z.object({
      source: sourceShape,
      jobId: z.number(),
      dispatched: z.boolean(),
    }),
    async handler(ctx, args) {
      const url = validateFeedUrl(args.url);
      const db = ctx.db<typeof schema>();
      let name = args.name.trim();
      if (!name) {
        try {
          name = new URL(url).hostname.replace(/^www\./, "");
        } catch {
          name = "Feed";
        }
      }
      const now = new Date();
      const inserted = await db
        .insert(schema.feedSources)
        .values({
          name,
          url,
          cadence: args.cadence,
          status: "active",
          nextCheckAt: now,
        })
        .returning();
      const source = inserted[0];
      if (!source) throw new Error("addSource: insert returned no rows");
      const jobRows = await db
        .insert(schema.jobs)
        .values({ kind: "check", sourceId: source.id, status: "queued" })
        .returning({ id: schema.jobs.id });
      const job = jobRows[0];
      if (!job) throw new Error("addSource: job insert returned no rows");
      const dispatched = await dispatchExecutor(
        ctx,
        "recordCheckResult",
        `A new feed source "${source.name}" (${source.url}) was just added and its first check job (job ${job.id}) is queued. Fetch the feed and draft posts from its new items now.`,
      );
      ctx.invalidateQueries();
      return { source: sourceOut(source, []), jobId: job.id, dispatched };
    },
  }),

  getSource: defineAction({
    description:
      "Returns one feed source with its drafts, its jobs, and its seen fingerprints (so the executor can dedupe).",
    request: z.object({ sourceId: z.number().int().positive() }),
    response: z.object({
      source: sourceShape,
      seenFingerprints: z.array(z.string()),
      drafts: z.array(draftShape),
      jobs: z.array(jobShape),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.feedSources)
        .where(eq(schema.feedSources.id, args.sourceId));
      const source = rows[0];
      if (!source) throw new Error("Source not found.");
      const drafts = await db
        .select()
        .from(schema.draftPosts)
        .where(eq(schema.draftPosts.sourceId, args.sourceId))
        .orderBy(desc(schema.draftPosts.id));
      const jobRows = await db
        .select()
        .from(schema.jobs)
        .where(eq(schema.jobs.sourceId, args.sourceId))
        .orderBy(desc(schema.jobs.id));
      return {
        source: sourceOut(source, drafts),
        seenFingerprints: parseFingerprints(source.seenFingerprints),
        drafts: drafts.map((d) => draftOut(d, source.name)),
        jobs: jobRows.map(jobOut),
      };
    },
  }),

  checkNow: defineAction({
    description:
      "Queues a check job for a source right now and dispatches the executor.",
    request: z.object({ sourceId: z.number().int().positive() }),
    response: z.object({
      jobId: z.number(),
      dispatched: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.feedSources)
        .where(eq(schema.feedSources.id, args.sourceId));
      const source = rows[0];
      if (!source) throw new Error("Source not found.");
      const jobRows = await db
        .insert(schema.jobs)
        .values({ kind: "check", sourceId: source.id, status: "queued" })
        .returning({ id: schema.jobs.id });
      const job = jobRows[0];
      if (!job) throw new Error("checkNow: job insert returned no rows");
      const dispatched = await dispatchExecutor(
        ctx,
        "recordCheckResult",
        `A check job (job ${job.id}) for "${source.name}" (${source.url}) was just queued by the member. Fetch the feed and draft posts from its new items now.`,
      );
      ctx.invalidateQueries();
      return { jobId: job.id, dispatched };
    },
  }),

  updateSource: defineAction({
    description:
      "Renames a source, changes its cadence, or pauses/resumes its watch.",
    request: z.object({
      sourceId: z.number().int().positive(),
      name: z.string().trim().min(1).max(120).optional(),
      cadence: cadenceEnum.optional(),
      paused: z.boolean().optional(),
    }),
    response: z.object({ source: sourceShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.feedSources)
        .where(eq(schema.feedSources.id, args.sourceId));
      const existing = rows[0];
      if (!existing) throw new Error("Source not found.");
      const patch: Partial<SourceRow> = {};
      if (args.name !== undefined) patch.name = args.name;
      if (args.cadence !== undefined && args.cadence !== existing.cadence) {
        patch.cadence = args.cadence;
        if (existing.lastCheckedAt) {
          patch.nextCheckAt = nextCheckFrom(existing.lastCheckedAt, args.cadence);
        }
      }
      if (args.paused !== undefined) {
        patch.status = args.paused ? "paused" : "active";
      }
      if (Object.keys(patch).length) {
        await db
          .update(schema.feedSources)
          .set(patch)
          .where(eq(schema.feedSources.id, args.sourceId));
      }
      const updatedRows = await db
        .select()
        .from(schema.feedSources)
        .where(eq(schema.feedSources.id, args.sourceId));
      const updated = updatedRows[0];
      if (!updated) throw new Error("Source not found after update.");
      const drafts = await db
        .select()
        .from(schema.draftPosts)
        .where(eq(schema.draftPosts.sourceId, args.sourceId));
      ctx.invalidateQueries();
      return { source: sourceOut(updated, drafts) };
    },
  }),

  removeSource: defineAction({
    description:
      "Deletes a feed source together with its drafts and jobs.",
    request: z.object({ sourceId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.feedSources)
        .where(eq(schema.feedSources.id, args.sourceId));
      if (!rows[0]) throw new Error("Source not found.");
      const drafts = await db
        .select()
        .from(schema.draftPosts)
        .where(eq(schema.draftPosts.sourceId, args.sourceId));
      const draftIds = drafts.map((d) => d.id);
      if (draftIds.length) {
        await db
          .delete(schema.jobs)
          .where(inArray(schema.jobs.draftId, draftIds));
      }
      await db
        .delete(schema.jobs)
        .where(eq(schema.jobs.sourceId, args.sourceId));
      await db
        .delete(schema.draftPosts)
        .where(eq(schema.draftPosts.sourceId, args.sourceId));
      await db
        .delete(schema.feedSources)
        .where(eq(schema.feedSources.id, args.sourceId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  approveDraft: defineAction({
    description:
      "Approves a draft (draft → approved) — only after it has cleared the Writers' Room (claims pass) or is a labelled pre-gate bypass. Approving NEVER posts anything.",
    request: z.object({ draftId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.draftPosts)
        .where(eq(schema.draftPosts.id, args.draftId));
      const draft = rows[0];
      if (!draft) throw new Error("Draft not found.");
      if (draft.status !== "draft" && draft.status !== "failed") {
        throw new Error(`Only a draft can be approved — this one is ${draft.status}.`);
      }
      if (
        draft.writersStatus !== "cleared" &&
        draft.writersStatus !== "bypass"
      ) {
        throw new Error(
          draft.writersStatus === "flagged"
            ? "This draft was flagged in the Writers' Room — its claims didn't pass. Read the writers notes, fix the copy or send it back through the room, then approve."
            : "This draft hasn't cleared the Writers' Room yet. Send it through the room first — nothing gets approved straight from the feed.",
        );
      }
      if (draft.writersStatus === "cleared" && draft.claimsPass !== true) {
        throw new Error(
          "This draft cleared the room without a claims pass on record, so it can't be approved. Send it back through the Writers' Room.",
        );
      }
      // A package-failed draft returns to "approved" so the member can
      // queue packaging again; the failure note is cleared on re-approval.
      await db
        .update(schema.draftPosts)
        .set({ status: "approved", packageNote: null })
        .where(eq(schema.draftPosts.id, args.draftId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  editDraft: defineAction({
    description: "Saves the member's edit of a draft's post copy.",
    request: z.object({
      draftId: z.number().int().positive(),
      draftCopy: z.string().trim().min(1).max(4000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.draftPosts)
        .where(eq(schema.draftPosts.id, args.draftId));
      const draft = rows[0];
      if (!draft) throw new Error("Draft not found.");
      if (draft.status === "packaged" || draft.status === "discarded") {
        throw new Error(`This draft is ${draft.status} and can no longer be edited.`);
      }
      // Editing the live copy of a cleared draft also updates the room's
      // copy, so what the member approves is exactly what they see; the
      // raw feed draft is never touched by an edit.
      await db
        .update(schema.draftPosts)
        .set({
          draftCopy: args.draftCopy,
          ...(draft.writersCopy != null
            ? { writersCopy: args.draftCopy }
            : {}),
        })
        .where(eq(schema.draftPosts.id, args.draftId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  discardDraft: defineAction({
    description: "Discards a draft (→ discarded). It will never be posted.",
    request: z.object({ draftId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.draftPosts)
        .where(eq(schema.draftPosts.id, args.draftId));
      const draft = rows[0];
      if (!draft) throw new Error("Draft not found.");
      if (draft.status === "packaged") {
        throw new Error("This draft has already been packaged and can't be discarded.");
      }
      await db
        .update(schema.draftPosts)
        .set({ status: "discarded" })
        .where(eq(schema.draftPosts.id, args.draftId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  queueWritersRoom: defineAction({
    description:
      "Sends a raw (or flagged) draft through the Writers' Room: queues a writers_room job and dispatches the executor, which runs the Hook/Angle, Copy/Voice, and Brand Guardian claims seats and writes back the rewritten copy, writers notes, and claims-pass flag via recordWritersRoomResult. A draft cannot be approved until the room clears it.",
    request: z.object({ draftId: z.number().int().positive() }),
    response: z.object({
      jobId: z.number(),
      dispatched: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.draftPosts)
        .where(eq(schema.draftPosts.id, args.draftId));
      const draft = rows[0];
      if (!draft) throw new Error("Draft not found.");
      if (draft.status !== "draft") {
        throw new Error(
          `Only a draft waiting on the Writers' Room can be sent — this one is ${draft.status}.`,
        );
      }
      if (
        draft.writersStatus !== "pending" &&
        draft.writersStatus !== "flagged"
      ) {
        throw new Error(
          draft.writersStatus === "in_room"
            ? "This draft is already in the Writers' Room."
            : draft.writersStatus === "cleared"
              ? "This draft has already cleared the Writers' Room."
              : "This draft was packaged before the Writers' Room gate existed — it's marked as a pre-gate bypass and doesn't go through the room.",
        );
      }
      // Dedupe: never queue a second room job for the same draft.
      const existing = await db
        .select()
        .from(schema.jobs)
        .where(eq(schema.jobs.draftId, draft.id));
      const open = existing.find(
        (j) =>
          j.kind === "writers_room" &&
          (j.status === "queued" || j.status === "claimed"),
      );
      if (open) {
        throw new Error("This draft is already in the Writers' Room.");
      }
      const jobRows = await db
        .insert(schema.jobs)
        .values({
          kind: "writers_room",
          sourceId: draft.sourceId,
          draftId: draft.id,
          status: "queued",
        })
        .returning({ id: schema.jobs.id });
      const job = jobRows[0];
      if (!job) throw new Error("queueWritersRoom: job insert returned no rows");
      await db
        .update(schema.draftPosts)
        .set({ writersStatus: "in_room" })
        .where(eq(schema.draftPosts.id, draft.id));
      const dispatched = await dispatchExecutor(
        ctx,
        "recordWritersRoomResult",
        `A raw draft (draft ${draft.id}, "${draft.itemTitle}") has a Writers' Room job (job ${job.id}) queued. Run the three seats over it and write back the rewrite, notes, and claims verdict now.`,
      );
      ctx.invalidateQueries();
      return { jobId: job.id, dispatched };
    },
  }),

  queuePackage: defineAction({
    description:
      "Queues a package job for an approved, Writers'-Room-cleared draft: the executor files it into Social Media Studio via receiveitem (source feed-to-post, sourceRef = feed item URL, description = approved draft copy, firstComment = source link, autoPackage false) and records the created item id. This lane never posts anything.",
    request: z.object({ draftId: z.number().int().positive() }),
    response: z.object({
      jobId: z.number(),
      dispatched: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.draftPosts)
        .where(eq(schema.draftPosts.id, args.draftId));
      const draft = rows[0];
      if (!draft) throw new Error("Draft not found.");
      if (draft.status !== "approved") {
        throw new Error("Only an approved draft can be sent for packaging.");
      }
      if (
        draft.writersStatus !== "cleared" &&
        draft.writersStatus !== "bypass"
      ) {
        throw new Error(
          "This draft hasn't cleared the Writers' Room, so it can't be packaged.",
        );
      }
      const jobRows = await db
        .insert(schema.jobs)
        .values({
          kind: "package",
          sourceId: draft.sourceId,
          draftId: draft.id,
          status: "queued",
        })
        .returning({ id: schema.jobs.id });
      const job = jobRows[0];
      if (!job) throw new Error("queuePackage: job insert returned no rows");
      const dispatched = await dispatchExecutor(
        ctx,
        "recordPackageResult",
        `An approved draft (draft ${draft.id}, "${draft.itemTitle}") has a package job (job ${job.id}) queued. File it into Social Media Studio now.`,
      );
      ctx.invalidateQueries();
      return { jobId: job.id, dispatched };
    },
  }),

  // -------------------------------------------------------------------------
  // Executor actions
  // -------------------------------------------------------------------------

  claimNextJob: defineAction({
    description:
      "Executor: claims the oldest queued job (FIFO) and marks it claimed; returns null when the queue is empty.",
    request: z.object({}),
    response: z.object({
      job: z
        .object({
          id: z.number(),
          kind: z.enum(["check", "writers_room", "package"]),
          sourceId: z.number().nullable(),
          draftId: z.number().nullable(),
          createdAt: z.string(),
        })
        .nullable(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const queued = await db
        .select()
        .from(schema.jobs)
        .where(eq(schema.jobs.status, "queued"))
        .orderBy(asc(schema.jobs.id))
        .limit(1);
      const job = queued[0];
      if (!job) return { job: null };
      await db
        .update(schema.jobs)
        .set({ status: "claimed", claimedAt: new Date() })
        .where(eq(schema.jobs.id, job.id));
      ctx.invalidateQueries();
      return {
        job: {
          id: job.id,
          kind: job.kind,
          sourceId: job.sourceId,
          draftId: job.draftId,
          createdAt: job.createdAt.toISOString(),
        },
      };
    },
  }),

  recordCheckResult: defineAction({
    description:
      "Executor: stores the new raw drafts from a feed check (deduped by fingerprint against the source's seen fingerprints), queues a Writers' Room job for each new draft, and updates the source's lastCheckedAt, nextCheckAt, and itemsSeen. Requires the Design Engine provenance object (designEngine) and stores it on the job row; refuses a contractPath that does not name the real master contract.",
    request: z.object({
      jobId: z.number().int().positive(),
      itemsFound: z.number().int().min(0),
      newItems: z.number().int().min(0),
      draftsCreated: z.number().int().min(0),
      lastCheckedAt: z.string().min(1).max(60),
      designEngine: designEngineShape,
      drafts: z
        .array(
          z.object({
            fingerprint: z.string().trim().min(1).max(300),
            itemTitle: z.string().trim().min(1).max(600),
            itemUrl: z.string().trim().min(1).max(2000),
            itemSummary: z.string().trim().max(2000).default(""),
            draftCopy: z.string().trim().min(1).max(4000),
          }),
        )
        .max(100)
        .default([]),
    }),
    response: z.object({
      ok: z.literal(true),
      draftsStored: z.number(),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; draftsStored: number }> {
      checkContractPath(args.designEngine.contractPath);
      const db = ctx.db<typeof schema>();
      const jobRows = await db
        .select()
        .from(schema.jobs)
        .where(eq(schema.jobs.id, args.jobId));
      const job = jobRows[0];
      if (!job) throw new Error("Job not found.");
      if (job.kind !== "check" || !job.sourceId) {
        throw new Error("That job is not a check job.");
      }
      if (job.status === "ready") {
        // Read back before repeating a write: already recorded.
        return { ok: true, draftsStored: 0 };
      }
      const sourceRows = await db
        .select()
        .from(schema.feedSources)
        .where(eq(schema.feedSources.id, job.sourceId));
      const source = sourceRows[0];
      if (!source) throw new Error("Source not found.");
      const seen = new Set(parseFingerprints(source.seenFingerprints));
      let stored = 0;
      for (const d of args.drafts) {
        if (seen.has(d.fingerprint)) continue;
        seen.add(d.fingerprint);
        const insertedDraft = await db
          .insert(schema.draftPosts)
          .values({
            sourceId: source.id,
            itemTitle: d.itemTitle,
            itemUrl: d.itemUrl,
            itemSummary: d.itemSummary,
            fingerprint: d.fingerprint,
            draftCopy: d.draftCopy,
            rawCopy: d.draftCopy,
            writersStatus: "pending",
            status: "draft",
          })
          .returning({ id: schema.draftPosts.id });
        const newDraft = insertedDraft[0];
        if (newDraft) {
          // Every raw draft goes through the Writers' Room before it can
          // be approved — queue its room job right away.
          await db.insert(schema.jobs).values({
            kind: "writers_room",
            sourceId: source.id,
            draftId: newDraft.id,
            status: "queued",
          });
          await db
            .update(schema.draftPosts)
            .set({ writersStatus: "in_room" })
            .where(eq(schema.draftPosts.id, newDraft.id));
        }
        stored += 1;
      }
      const checkedAt = new Date(args.lastCheckedAt);
      const checked = Number.isNaN(checkedAt.getTime()) ? new Date() : checkedAt;
      await db
        .update(schema.feedSources)
        .set({
          lastCheckedAt: checked,
          nextCheckAt: nextCheckFrom(checked, source.cadence),
          itemsSeen: source.itemsSeen + args.itemsFound,
          seenFingerprints: JSON.stringify([...seen]),
          lastError: null,
        })
        .where(eq(schema.feedSources.id, source.id));
      await db
        .update(schema.jobs)
        .set({
          status: "ready",
          resultNote: `Checked: ${args.itemsFound} item(s) in feed, ${args.newItems} new, ${stored} draft(s) stored and sent to the Writers' Room.`,
          designEngineJson: JSON.stringify(args.designEngine),
        })
        .where(eq(schema.jobs.id, job.id));
      ctx.invalidateQueries();
      return { ok: true, draftsStored: stored };
    },
  }),

  recordWritersRoomResult: defineAction({
    description:
      "Executor: records the Writers' Room verdict for a draft — the rewritten post copy, the writers notes (one per seat), and the claims-pass flag. A claims pass promotes the rewrite to the draft's live copy and clears it for member approval; a failed claims check flags the draft and keeps the raw copy live. Requires the Design Engine provenance object (designEngine) and stores it on the job row; refuses a contractPath that does not name the real master contract.",
    request: z.object({
      jobId: z.number().int().positive(),
      writersCopy: z.string().trim().min(1).max(4000),
      writersNotes: z.string().trim().min(1).max(4000),
      claimsPass: z.boolean(),
      designEngine: designEngineShape,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      checkContractPath(args.designEngine.contractPath);
      const db = ctx.db<typeof schema>();
      const jobRows = await db
        .select()
        .from(schema.jobs)
        .where(eq(schema.jobs.id, args.jobId));
      const job = jobRows[0];
      if (!job) throw new Error("Job not found.");
      if (job.kind !== "writers_room" || !job.draftId) {
        throw new Error("That job is not a Writers' Room job.");
      }
      if (job.status === "ready") return { ok: true };
      const draftRows = await db
        .select()
        .from(schema.draftPosts)
        .where(eq(schema.draftPosts.id, job.draftId));
      const draft = draftRows[0];
      if (!draft) throw new Error("Draft not found.");
      const now = new Date();
      if (args.claimsPass) {
        await db
          .update(schema.draftPosts)
          .set({
            writersCopy: args.writersCopy,
            draftCopy: args.writersCopy,
            writersNotes: args.writersNotes,
            claimsPass: true,
            writersStatus: "cleared",
            writersReviewedAt: now,
          })
          .where(eq(schema.draftPosts.id, job.draftId));
      } else {
        await db
          .update(schema.draftPosts)
          .set({
            writersCopy: args.writersCopy,
            writersNotes: args.writersNotes,
            claimsPass: false,
            writersStatus: "flagged",
            writersReviewedAt: now,
          })
          .where(eq(schema.draftPosts.id, job.draftId));
      }
      await db
        .update(schema.jobs)
        .set({
          status: "ready",
          resultNote: args.claimsPass
            ? "Writers' Room: cleared — rewrite stored, claims pass."
            : "Writers' Room: flagged — claims check failed, see writers notes.",
          designEngineJson: JSON.stringify(args.designEngine),
        })
        .where(eq(schema.jobs.id, job.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordPackageResult: defineAction({
    description:
      "Executor: records the Social Media Studio item id created for an approved draft and marks the draft packaged. Requires the Design Engine provenance object (designEngine) and stores it on the job row; refuses a contractPath that does not name the real master contract.",
    request: z.object({
      jobId: z.number().int().positive(),
      socialMediaStudioItemId: z.string().trim().min(1).max(200),
      outcome: z.string().trim().min(1).max(1000),
      designEngine: designEngineShape,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      checkContractPath(args.designEngine.contractPath);
      const db = ctx.db<typeof schema>();
      const jobRows = await db
        .select()
        .from(schema.jobs)
        .where(eq(schema.jobs.id, args.jobId));
      const job = jobRows[0];
      if (!job) throw new Error("Job not found.");
      if (job.kind !== "package" || !job.draftId) {
        throw new Error("That job is not a package job.");
      }
      if (job.status === "ready") return { ok: true };
      await db
        .update(schema.draftPosts)
        .set({
          status: "packaged",
          socialMediaStudioItemId: args.socialMediaStudioItemId,
          packageNote: args.outcome,
        })
        .where(eq(schema.draftPosts.id, job.draftId));
      await db
        .update(schema.jobs)
        .set({
          status: "ready",
          resultNote: args.outcome,
          designEngineJson: JSON.stringify(args.designEngine),
        })
        .where(eq(schema.jobs.id, job.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordJobFailure: defineAction({
    description:
      "Executor: records a job's real failure reason; marks the job failed, the source's lastError (check jobs), the draft back to Writers'-Room-pending with the reason in its writers notes (writers_room jobs), and the draft failed (package jobs).",
    request: z.object({
      jobId: z.number().int().positive(),
      reason: z.string().trim().min(1).max(1000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const jobRows = await db
        .select()
        .from(schema.jobs)
        .where(eq(schema.jobs.id, args.jobId));
      const job = jobRows[0];
      if (!job) throw new Error("Job not found.");
      if (job.status === "ready") return { ok: true };
      await db
        .update(schema.jobs)
        .set({ status: "failed", resultNote: args.reason })
        .where(eq(schema.jobs.id, job.id));
      if (job.kind === "check" && job.sourceId) {
        await db
          .update(schema.feedSources)
          .set({ lastError: args.reason })
          .where(eq(schema.feedSources.id, job.sourceId));
      }
      if (job.kind === "writers_room" && job.draftId) {
        await db
          .update(schema.draftPosts)
          .set({
            writersStatus: "pending",
            writersNotes: `Writers' Room run failed: ${args.reason}`,
          })
          .where(eq(schema.draftPosts.id, job.draftId));
      }
      if (job.kind === "package" && job.draftId) {
        await db
          .update(schema.draftPosts)
          .set({ status: "failed", packageNote: args.reason })
          .where(eq(schema.draftPosts.id, job.draftId));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
