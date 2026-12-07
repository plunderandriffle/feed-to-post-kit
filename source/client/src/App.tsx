import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Studio = ApiResponse<typeof api, "getStudio">;
type Source = Studio["sources"][number];
type Draft = Studio["latestDrafts"][number];
type SourceDetail = ApiResponse<typeof api, "getSource">;

function fmtDate(iso: string | null): string {
  if (!iso) return "Not yet";
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const STATUS_LABEL: Record<Draft["status"], string> = {
  draft: "Ready to approve",
  approved: "Approved",
  packaged: "In Social Media Studio",
  discarded: "Discarded",
  failed: "Packaging failed",
};

const WRITERS_LABEL: Record<Draft["writersStatus"], string> = {
  pending: "Writers' Room: waiting",
  in_room: "In the Writers' Room",
  cleared: "Writers' Room: cleared",
  flagged: "Writers' Room: flagged",
  bypass: "Pre-gate bypass",
};

function writersChipClass(status: Draft["writersStatus"]): string {
  switch (status) {
    case "cleared":
      return "bg-[#eef3ee] text-[#234434] border border-[#234434]";
    case "flagged":
      return "bg-[#fdf0e9] text-[#9a3412]";
    case "in_room":
      return "bg-[#fdf6e3] text-[#7a5b12]";
    case "bypass":
      return "bg-[#f3efe6] text-[#5c6a61]";
    default:
      return "bg-[#f3efe6] text-[#5c6a61]";
  }
}

const JOB_KIND_LABEL: Record<string, string> = {
  check: "Feed check",
  writers_room: "Writers' Room",
  package: "Package",
};

function chipClass(status: Draft["status"]): string {
  switch (status) {
    case "draft":
      return "bg-[#234434] text-white";
    case "approved":
      return "bg-[#eef3ee] text-[#234434] border border-[#234434]";
    case "packaged":
      return "bg-[#eef3ee] text-[#5c6a61]";
    case "failed":
      return "bg-[#fdf0e9] text-[#9a3412]";
    default:
      return "bg-[#f3efe6] text-[#5c6a61]";
  }
}

function DraftCard({
  draft,
  onChanged,
}: {
  draft: Draft;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [copy, setCopy] = useState(draft.draftCopy);
  const [err, setErr] = useState("");

  const approve = useMutation({
    mutationFn: async () => await api.approveDraft({ draftId: draft.id }),
    onSuccess: onChanged,
    onError: (e) => setErr(e.message),
  });
  const saveEdit = useMutation({
    mutationFn: async () =>
      await api.editDraft({ draftId: draft.id, draftCopy: copy }),
    onSuccess: () => {
      setEditing(false);
      onChanged();
    },
    onError: (e) => setErr(e.message),
  });
  const discard = useMutation({
    mutationFn: async () => await api.discardDraft({ draftId: draft.id }),
    onSuccess: onChanged,
    onError: (e) => setErr(e.message),
  });
  const pack = useMutation({
    mutationFn: async () => await api.queuePackage({ draftId: draft.id }),
    onSuccess: onChanged,
    onError: (e) => setErr(e.message),
  });
  const room = useMutation({
    mutationFn: async () =>
      await api.queueWritersRoom({ draftId: draft.id }),
    onSuccess: onChanged,
    onError: (e) => setErr(e.message),
  });

  const needsRoom =
    draft.status === "draft" &&
    draft.writersStatus !== "cleared" &&
    draft.writersStatus !== "bypass";
  const mainLabel = needsRoom
    ? "Waiting on Writers' Room"
    : STATUS_LABEL[draft.status];
  const rawCopy = draft.rawCopy ?? draft.draftCopy;
  const showRawComparison =
    draft.writersCopy != null && draft.writersCopy !== rawCopy;

  return (
    <article className="rounded-2xl border border-[var(--border)] bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-[var(--dim)] uppercase">
            {draft.sourceName} · {fmtDate(draft.createdAt)}
          </p>
          <h3 className="mt-1 leading-snug font-semibold text-[var(--text)]">
            <a
              href={draft.itemUrl}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-[2.75rem] items-center underline decoration-[#c9d4c9] underline-offset-2"
            >
              {draft.itemTitle}
            </a>
          </h3>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span
            className={`rounded-full px-2.5 py-1.5 text-xs font-semibold ${chipClass(draft.status)}`}
          >
            {mainLabel}
          </span>
          <span
            className={`rounded-full px-2.5 py-1.5 text-xs font-semibold ${writersChipClass(draft.writersStatus)}`}
          >
            {WRITERS_LABEL[draft.writersStatus]}
            {draft.writersStatus === "cleared" && draft.claimsPass
              ? " · claims PASS"
              : ""}
            {draft.writersStatus === "flagged" ? " · claims failed" : ""}
          </span>
        </div>
      </div>

      <ol
        aria-label="Pipeline"
        className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium text-[var(--dim)]"
      >
        <li className="rounded-full bg-[var(--bg)] px-2 py-1.5">Feed item</li>
        <li aria-hidden="true">→</li>
        <li className="rounded-full bg-[var(--bg)] px-2 py-1.5">Raw draft</li>
        <li aria-hidden="true">→</li>
        <li
          className={`rounded-full px-2 py-1.5 ${
            draft.writersStatus === "cleared"
              ? "bg-[#234434] text-white"
              : draft.writersStatus === "bypass"
                ? "bg-[var(--bg)]"
                : "bg-[#fdf6e3] text-[#7a5b12]"
          }`}
        >
          Writers' Room
        </li>
        <li aria-hidden="true">→</li>
        <li
          className={`rounded-full px-2 py-1.5 ${
            draft.status === "approved" || draft.status === "packaged"
              ? "bg-[#234434] text-white"
              : "bg-[var(--bg)]"
          }`}
        >
          Your approval
        </li>
        <li aria-hidden="true">→</li>
        <li
          className={`rounded-full px-2 py-1.5 ${
            draft.status === "packaged"
              ? "bg-[#234434] text-white"
              : "bg-[var(--bg)]"
          }`}
        >
          Social Media Studio
        </li>
      </ol>

      {draft.itemSummary ? (
        <p className="mt-2 line-clamp-3 text-sm text-[var(--dim)]">
          {draft.itemSummary}
        </p>
      ) : null}

      {editing ? (
        <div className="mt-3">
          <label htmlFor={`copy-${draft.id}`} className="text-sm font-medium">
            Post copy
          </label>
          <textarea
            id={`copy-${draft.id}`}
            {...FIELDS.editDraft.draftCopy}
            value={copy}
            onChange={(e) => setCopy(e.target.value)}
            rows={5}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (!copy.trim()) {
                  setErr("The post copy can't be empty.");
                  return;
                }
                saveEdit.mutate();
              }}
              disabled={saveEdit.isPending}
              className="rounded-full bg-[#234434] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Save copy
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setCopy(draft.draftCopy);
              }}
              className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-xs font-semibold tracking-wide text-[var(--dim)] uppercase">
            {draft.writersStatus === "cleared"
              ? "Writers' Room copy — this is what you'd approve"
              : draft.writersStatus === "flagged"
                ? "Raw draft — the room's rewrite was flagged, so this stays live"
                : draft.writersStatus === "bypass"
                  ? "Post copy"
                  : "Raw draft — not final until the Writers' Room clears it"}
          </p>
          <p className="mt-1 rounded-xl bg-[var(--bg)] px-3 py-2.5 text-sm whitespace-pre-wrap text-[var(--text)] [overflow-wrap:anywhere]">
            {draft.draftCopy}
          </p>
          {showRawComparison && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-medium text-[var(--dim)]">
                {draft.writersStatus === "flagged"
                  ? "See the flagged rewrite and the raw draft"
                  : "See the original raw draft"}
              </summary>
              {draft.writersStatus === "flagged" && draft.writersCopy ? (
                <>
                  <p className="mt-2 text-xs font-semibold tracking-wide text-[#9a3412] uppercase">
                    Flagged rewrite — not live
                  </p>
                  <p className="mt-1 rounded-xl bg-[#fdf0e9] px-3 py-2.5 text-sm whitespace-pre-wrap text-[var(--text)] [overflow-wrap:anywhere]">
                    {draft.writersCopy}
                  </p>
                </>
              ) : null}
              <p className="mt-2 text-xs font-semibold tracking-wide text-[var(--dim)] uppercase">
                Raw feed draft
              </p>
              <p className="mt-1 rounded-xl border border-dashed border-[var(--border)] px-3 py-2.5 text-sm whitespace-pre-wrap text-[var(--dim)] [overflow-wrap:anywhere]">
                {rawCopy}
              </p>
            </details>
          )}
        </div>
      )}

      {draft.writersNotes ? (
        <div className="mt-3 rounded-xl bg-[#eef3ee] px-3 py-2.5">
          <p className="text-xs font-semibold tracking-wide text-[#234434] uppercase">
            Writers' Room notes
            {draft.writersReviewedAt
              ? ` · ${fmtDate(draft.writersReviewedAt)}`
              : ""}
          </p>
          <p className="mt-1 text-sm whitespace-pre-wrap text-[var(--text)]">
            {draft.writersNotes}
          </p>
          {draft.claimsPass != null && draft.writersStatus !== "bypass" ? (
            <p
              className={`mt-1 text-xs font-semibold ${
                draft.claimsPass ? "text-[#234434]" : "text-[#9a3412]"
              }`}
            >
              {draft.claimsPass
                ? "Claims check: PASS — every fact traces to the feed item."
                : "Claims check: FAILED — see the notes for the claim that didn't hold up."}
            </p>
          ) : null}
        </div>
      ) : null}

      {draft.writersStatus === "bypass" ? (
        <p className="mt-2 text-xs text-[var(--dim)]">
          This draft was packaged before the Writers' Room gate existed, so
          it never went through the room — it's kept as-is and labelled a
          pre-gate bypass, not silently rewritten.
        </p>
      ) : null}

      {draft.status === "packaged" && draft.socialMediaStudioItemId ? (
        <p className="mt-2 text-xs text-[var(--dim)]">
          Filed in Social Media Studio as item {draft.socialMediaStudioItemId}.
          Posting happens there — pick the profile and platforms and approve
          the post in that Space.
        </p>
      ) : null}
      {draft.status === "failed" && draft.packageNote ? (
        <p className="mt-2 text-xs text-[#9a3412]">{draft.packageNote}</p>
      ) : null}
      {err ? <p className="mt-2 text-sm text-[#9a3412]">{err}</p> : null}

      {!editing && (
        <div className="mt-3 flex flex-wrap gap-2">
          {draft.status === "draft" &&
            draft.writersStatus === "pending" && (
              <>
                <button
                  type="button"
                  onClick={() => room.mutate()}
                  disabled={room.isPending}
                  className="rounded-full bg-[#234434] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Send to Writers' Room
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
                >
                  Edit copy
                </button>
                <button
                  type="button"
                  onClick={() => discard.mutate()}
                  disabled={discard.isPending}
                  className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium text-[#9a3412] disabled:opacity-50"
                >
                  Discard
                </button>
              </>
            )}
          {draft.status === "draft" && draft.writersStatus === "in_room" && (
            <>
              <span className="rounded-full bg-[#fdf6e3] px-4 py-2 text-sm font-medium text-[#7a5b12]">
                In the Writers' Room — the rewrite lands here when the
                three seats are done
              </span>
              <button
                type="button"
                onClick={() => discard.mutate()}
                disabled={discard.isPending}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium text-[#9a3412] disabled:opacity-50"
              >
                Discard
              </button>
            </>
          )}
          {draft.status === "draft" && draft.writersStatus === "flagged" && (
            <>
              <button
                type="button"
                onClick={() => room.mutate()}
                disabled={room.isPending}
                className="rounded-full bg-[#234434] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Send back to Writers' Room
              </button>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
              >
                Edit copy
              </button>
              <button
                type="button"
                onClick={() => discard.mutate()}
                disabled={discard.isPending}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium text-[#9a3412] disabled:opacity-50"
              >
                Discard
              </button>
            </>
          )}
          {draft.status === "draft" &&
            (draft.writersStatus === "cleared" ||
              draft.writersStatus === "bypass") && (
              <>
                <button
                  type="button"
                  onClick={() => approve.mutate()}
                  disabled={approve.isPending}
                  className="rounded-full bg-[#234434] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
                >
                  Edit copy
                </button>
                <button
                  type="button"
                  onClick={() => discard.mutate()}
                  disabled={discard.isPending}
                  className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium text-[#9a3412] disabled:opacity-50"
                >
                  Discard
                </button>
              </>
            )}
          {draft.status === "failed" && (
            <>
              <button
                type="button"
                onClick={() => approve.mutate()}
                disabled={approve.isPending}
                className="rounded-full bg-[#234434] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Approve again to retry packaging
              </button>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
              >
                Edit copy
              </button>
            </>
          )}
          {draft.status === "approved" && (
            <>
              <button
                type="button"
                onClick={() => pack.mutate()}
                disabled={pack.isPending}
                className="rounded-full bg-[#234434] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Send to Social Media Studio
              </button>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
              >
                Edit copy
              </button>
              <button
                type="button"
                onClick={() => discard.mutate()}
                disabled={discard.isPending}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium text-[#9a3412] disabled:opacity-50"
              >
                Discard
              </button>
            </>
          )}
        </div>
      )}
      {draft.status === "draft" && needsRoom && (
        <p className="mt-2 text-xs text-[var(--dim)]">
          Nothing gets approved straight from the feed — the Writers' Room
          (hook &amp; angle, copy &amp; voice, claims check) has to clear
          this draft first.
        </p>
      )}
      {draft.status === "draft" && !needsRoom && (
        <p className="mt-2 text-xs text-[var(--dim)]">
          Approving never posts anything — it only marks this draft ready to
          send on.
        </p>
      )}
    </article>
  );
}

function SourceCard({
  source,
  selected,
  onSelect,
  onChanged,
}: {
  source: Source;
  selected: boolean;
  onSelect: () => void;
  onChanged: () => void;
}) {
  const [err, setErr] = useState("");
  const check = useMutation({
    mutationFn: async () => await api.checkNow({ sourceId: source.id }),
    onSuccess: onChanged,
    onError: (e) => setErr(e.message),
  });
  const togglePause = useMutation({
    mutationFn: async () =>
      await api.updateSource({
        sourceId: source.id,
        paused: source.status === "active",
      }),
    onSuccess: onChanged,
    onError: (e) => setErr(e.message),
  });
  const remove = useMutation({
    mutationFn: async () => await api.removeSource({ sourceId: source.id }),
    onSuccess: onChanged,
    onError: (e) => setErr(e.message),
  });
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  return (
    <article
      className={`rounded-2xl border bg-white p-4 shadow-sm ${
        selected ? "border-[#234434]" : "border-[var(--border)]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={onSelect}
          className="min-w-0 text-left"
          aria-label={`View ${source.name}`}
        >
          <h3 className="font-display text-xl leading-tight font-semibold text-[var(--text)]">
            {source.name}
          </h3>
          <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-[var(--dim)]">
            {source.url}
          </p>
        </button>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1.5 text-xs font-semibold ${
            source.status === "active"
              ? "bg-[#eef3ee] text-[#234434]"
              : "bg-[#f3efe6] text-[#5c6a61]"
          }`}
        >
          {source.status === "active" ? "Watching" : "Paused"}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        <div className="rounded-xl bg-[var(--bg)] px-2 py-2">
          <dt className="text-xs tracking-wide text-[var(--dim)] uppercase">
            Cadence
          </dt>
          <dd className="text-sm font-semibold capitalize">{source.cadence}</dd>
        </div>
        <div className="rounded-xl bg-[var(--bg)] px-2 py-2">
          <dt className="text-xs tracking-wide text-[var(--dim)] uppercase">
            Items seen
          </dt>
          <dd className="text-sm font-semibold">{source.itemsSeen}</dd>
        </div>
        <div className="rounded-xl bg-[var(--bg)] px-2 py-2">
          <dt className="text-xs tracking-wide text-[var(--dim)] uppercase">
            In Writers' Room
          </dt>
          <dd className="text-sm font-semibold">
            {source.writersPendingCount}
          </dd>
        </div>
        <div className="rounded-xl bg-[var(--bg)] px-2 py-2">
          <dt className="text-xs tracking-wide text-[var(--dim)] uppercase">
            Cleared to approve
          </dt>
          <dd className="text-sm font-semibold">{source.pendingCount}</dd>
        </div>
      </dl>

      <p className="mt-2 text-xs text-[var(--dim)]">
        Last checked: {fmtDate(source.lastCheckedAt)} · Next:{" "}
        {source.status === "paused" ? "— (paused)" : fmtDate(source.nextCheckAt)}
      </p>
      {source.draftCount === 0 && !source.lastError ? (
        <p className="mt-1 text-xs text-[var(--dim)]">
          No drafts from this source yet — the first check is on its way.
        </p>
      ) : null}
      {source.lastError ? (
        <p className="mt-1 text-xs text-[#9a3412]">
          Last check hit a problem: {source.lastError}
        </p>
      ) : null}
      {err ? <p className="mt-1 text-sm text-[#9a3412]">{err}</p> : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => check.mutate()}
          disabled={check.isPending}
          className="rounded-full bg-[#234434] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Check now
        </button>
        <button
          type="button"
          onClick={() => togglePause.mutate()}
          disabled={togglePause.isPending}
          className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {source.status === "active" ? "Pause watch" : "Resume watch"}
        </button>
        {confirmingRemove ? (
          <>
            <button
              type="button"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
              className="rounded-full bg-[#9a3412] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Remove source &amp; its drafts
            </button>
            <button
              type="button"
              onClick={() => setConfirmingRemove(false)}
              className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
            >
              Keep it
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingRemove(true)}
            className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium text-[#9a3412]"
          >
            Remove
          </button>
        )}
      </div>
    </article>
  );
}

function SourceDetail({
  detail,
  onChanged,
}: {
  detail: SourceDetail;
  onChanged: () => void;
}) {
  const { source } = detail;
  const [name, setName] = useState(source.name);
  const [cadence, setCadence] = useState(source.cadence);
  const [err, setErr] = useState("");
  const save = useMutation({
    mutationFn: async () =>
      await api.updateSource({
        sourceId: source.id,
        name: name.trim() || undefined,
        cadence,
      }),
    onSuccess: onChanged,
    onError: (e) => setErr(e.message),
  });

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-white p-4 shadow-sm">
      <h2 className="font-display text-2xl font-semibold">
        {source.name} — settings &amp; history
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <label htmlFor="src-name" className="text-sm font-medium">
            Source name
          </label>
          <input
            id="src-name"
            {...FIELDS.updateSource.name}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="src-cadence" className="text-sm font-medium">
            Check cadence
          </label>
          <select
            id="src-cadence"
            value={cadence}
            onChange={(e) =>
              setCadence(e.target.value as Source["cadence"])
            }
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          >
            <option value="hourly">Hourly</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          if (!name.trim()) {
            setErr("Give the source a name.");
            return;
          }
          save.mutate();
        }}
        disabled={save.isPending}
        className="mt-3 rounded-full bg-[#234434] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        Save settings
      </button>
      {err ? <p className="mt-2 text-sm text-[#9a3412]">{err}</p> : null}

      <h3 className="mt-5 text-sm font-semibold tracking-wide uppercase">
        Recent jobs
      </h3>
      {detail.jobs.length === 0 ? (
        <p className="mt-1 text-sm text-[var(--dim)]">No jobs yet.</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {detail.jobs.slice(0, 8).map((j) => (
            <li key={j.id} className="text-sm text-[var(--dim)]">
              <span className="font-medium text-[var(--text)]">
                {JOB_KIND_LABEL[j.kind] ?? j.kind}
              </span>{" "}
              · {j.status} · {fmtDate(j.createdAt)}
              {j.resultNote ? ` — ${j.resultNote}` : ""}
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-5 text-sm font-semibold tracking-wide uppercase">
        All drafts from this source
      </h3>
      {detail.drafts.length === 0 ? (
        <p className="mt-1 text-sm text-[var(--dim)]">
          No drafts yet — when the feed publishes something new, its draft
          will appear here.
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          {detail.drafts.map((d) => (
            <DraftCard key={d.id} draft={d} onChanged={onChanged} />
          ))}
        </div>
      )}
    </section>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [cadence, setCadence] = useState<"hourly" | "daily" | "weekly">(
    "daily",
  );
  const [formErr, setFormErr] = useState("");

  const studio = useQuery({
    queryKey: ["studio"],
    queryFn: () => api.getStudio({}),
  });
  const detail = useQuery({
    queryKey: ["source", selectedId],
    queryFn: () => api.getSource({ sourceId: selectedId as number }),
    enabled: selectedId != null,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["studio"] });
    void queryClient.invalidateQueries({ queryKey: ["source"] });
  };

  const addSource = useMutation({
    mutationFn: async () =>
      await api.addSource({ url: url.trim(), name: name.trim(), cadence }),
    onSuccess: (res) => {
      setUrl("");
      setName("");
      setFormErr("");
      setSelectedId(res.source.id);
      refresh();
    },
    onError: (e) => setFormErr(e.message),
  });

  function onAdd(e: FormEvent) {
    e.preventDefault();
    if (!url.trim()) {
      setFormErr("Paste a feed URL first.");
      return;
    }
    addSource.mutate();
  }

  const stats = studio.data?.stats;

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-3xl px-4 pb-10">
        <header className="pt-6">
          <h1 className="font-display text-4xl leading-tight font-semibold text-[var(--text)]">
            The feed becomes the post pipeline.
          </h1>
          <p className="mt-2 text-base text-[var(--dim)]">
            Point Muse at a feed or source you follow, and every new item
            becomes a raw draft — then the Writers' Room works it over
            before it can reach you for approval. Deduped, claims-checked,
            never auto-posted.
          </p>
          <p className="mt-3 rounded-2xl border border-[#234434] bg-[#eef3ee] px-4 py-3 text-sm font-medium text-[#234434]">
            You set the watch once; Muse checks on your schedule and
            drafts — then every post goes through the Writers' Room first:
            a hook &amp; angle pass, a copy &amp; voice pass, and a claims
            check against the feed item. Nothing is approvable until the
            room clears it, and nothing posts until you approve.
          </p>
        </header>

        {stats && (
          <section
            aria-label="Board totals"
            className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
          >
            {[
              { label: "Sources watched", value: stats.sources },
              { label: "In Writers' Room", value: stats.writersRoom },
              { label: "Cleared to approve", value: stats.draftsReady },
              { label: "Approved", value: stats.approved },
              { label: "Packaged", value: stats.packaged },
            ].map((t) => (
              <div
                key={t.label}
                className="rounded-2xl border border-[var(--border)] bg-white px-4 py-3 shadow-sm"
              >
                <p className="font-display text-3xl font-semibold">{t.value}</p>
                <p className="text-xs tracking-wide text-[var(--dim)] uppercase">
                  {t.label}
                </p>
              </div>
            ))}
          </section>
        )}

        <section className="mt-5 rounded-2xl border border-[var(--border)] bg-white p-4 shadow-sm">
          <h2 className="font-display text-2xl font-semibold">Add a feed</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Paste an RSS or Atom feed URL — or the address of a page that has
            one; Muse will find the feed on it. The first check starts right
            away.
          </p>
          <form onSubmit={onAdd} className="mt-3 space-y-3">
            <div>
              <label htmlFor="feed-url" className="text-sm font-medium">
                Feed URL
              </label>
              <input
                id="feed-url"
                {...FIELDS.addSource.url}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/feed.xml"
                inputMode="url"
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="feed-name" className="text-sm font-medium">
                  Name (optional)
                </label>
                <input
                  id="feed-name"
                  {...FIELDS.addSource.name}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Defaults to the site name"
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="feed-cadence" className="text-sm font-medium">
                  Check cadence
                </label>
                <select
                  id="feed-cadence"
                  value={cadence}
                  onChange={(e) =>
                    setCadence(
                      e.target.value as "hourly" | "daily" | "weekly",
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                >
                  <option value="hourly">Hourly</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
            </div>
            {formErr ? (
              <p className="text-sm text-[#9a3412]">{formErr}</p>
            ) : null}
            <button
              type="submit"
              disabled={addSource.isPending}
              className="w-full rounded-full bg-[#234434] px-5 py-3 text-base font-semibold text-white disabled:opacity-50 sm:w-auto"
            >
              {addSource.isPending ? "Adding…" : "Add feed & start watching"}
            </button>
          </form>
        </section>

        {studio.isPending && (
          <p className="mt-6 text-sm text-[var(--dim)]">Loading the board…</p>
        )}
        {studio.error && (
          <p className="mt-6 text-sm text-[#9a3412]">
            The board couldn't load: {String(studio.error)}
          </p>
        )}

        {studio.data && studio.data.sources.length === 0 && (
          <p className="mt-6 rounded-2xl border border-dashed border-[var(--border)] bg-white px-4 py-6 text-center text-sm text-[var(--dim)]">
            No feeds yet. Add your first feed above and its first drafted
            posts will come back here, ready to approve.
          </p>
        )}

        {studio.data && studio.data.sources.length > 0 && (
          <>
            <h2 className="font-display mt-7 text-2xl font-semibold">
              Your sources
            </h2>
            <div className="mt-3 space-y-3">
              {studio.data.sources.map((s) => (
                <SourceCard
                  key={s.id}
                  source={s}
                  selected={selectedId === s.id}
                  onSelect={() =>
                    setSelectedId(selectedId === s.id ? null : s.id)
                  }
                  onChanged={refresh}
                />
              ))}
            </div>
          </>
        )}

        {selectedId != null && detail.data && (
          <div className="mt-5">
            <SourceDetail detail={detail.data} onChanged={refresh} />
          </div>
        )}
        {selectedId != null && detail.isPending && (
          <p className="mt-5 text-sm text-[var(--dim)]">Loading source…</p>
        )}

        {studio.data && studio.data.latestDrafts.length > 0 && (
          <>
            <h2 className="font-display mt-7 text-2xl font-semibold">
              Latest drafts
            </h2>
            <div className="mt-3 space-y-3">
              {studio.data.latestDrafts.map((d) => (
                <DraftCard key={d.id} draft={d} onChanged={refresh} />
              ))}
            </div>
          </>
        )}

        <footer className="mt-8 text-xs leading-relaxed text-[var(--dim)]">
          <p>
            The Writers' Room sits between the feed and you: three seats —
            Hook &amp; Angle (lead with why it matters), Copy &amp; Voice
            (plain, tight, in your voice), and Brand Guardian (every fact
            traces to the feed item; no invented claims or metrics). The
            room's rewrite replaces the raw draft only on a claims pass, the
            raw draft stays on the record for comparison, and the source
            link stays out of the post body — it rides as the first comment
            when the post is packaged.
          </p>
          <p className="mt-2">
            How this differs from Social Media Studio: that Space packages
            videos for social. This one turns feed items into drafted posts —
            a partial overlap, a different pipeline. Approved drafts are filed
            into Social Media Studio for packaging; posting itself happens
            there, under your approval, never here.
          </p>
        </footer>
      </main>
    </div>
  );
}
