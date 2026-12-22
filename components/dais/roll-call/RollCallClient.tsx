"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Check } from "@/components/icons/Check";
import { LiveDot } from "@/components/icons/LiveDot";
import { Plus } from "@/components/icons/Plus";
import { Search } from "@/components/icons/Search";
import { addFloorMember, saveRollCall } from "@/lib/dais/roll-call-actions";
import {
  ROLL_STATUSES,
  ROLL_STATUS_LABELS,
  rollCallTotals,
  type RollCallData,
  type RollStatus,
} from "@/lib/dais/roll-call-types";
import { cn } from "@/lib/utils";
import { CountryFlag } from "../CountryFlag";
import { daisFocus, daisType } from "../styles";

type Filter = "all" | "present" | "absent";

type Props = {
  committeeName: string;
  data: RollCallData;
  readOnly: boolean;
};

type Feedback = { tone: "ok" | "error"; text: string } | null;

function timeOf(iso: string) {
  // Conference time, so the server and the browser render the same text.
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Karachi",
  });
}

const pillBase = cn(
  daisType.labelSm,
  "rounded-full px-4 py-1 transition-colors duration-150 ease-out",
);
const quietButton = cn(
  daisType.labelSm,
  daisFocus,
  "rounded-full border border-(--dais-outline-variant) bg-(--dais-surface-low) px-4 py-2 text-(--dais-on-surface-variant)",
  "transition-colors duration-150 ease-out hover:text-(--dais-on-surface) disabled:cursor-not-allowed disabled:opacity-50",
);
const fieldBase = cn(
  daisType.bodyMd,
  "rounded-full border border-(--dais-outline-variant) text-(--dais-on-surface) placeholder:text-(--dais-on-surface-variant)/60",
  "focus:border-(--dais-primary) focus:ring-1 focus:ring-(--dais-primary) focus:outline-none",
);

function statusButtonClass(active: boolean, kind: RollStatus) {
  if (!active) {
    return cn(pillBase, "text-(--dais-on-surface-variant) enabled:hover:text-(--dais-on-surface)");
  }
  if (kind === "present_voting")
    return cn(pillBase, "bg-(--dais-primary) text-(--dais-on-primary)");
  if (kind === "present") {
    return cn(pillBase, "bg-(--dais-secondary-container) text-(--dais-on-secondary-container)");
  }
  return cn(pillBase, "bg-(--dais-error-container) text-(--dais-on-error-container)");
}

export function RollCallClient({ committeeName, data, readOnly }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { session } = data;

  // Unsaved changes, laid over what the server last returned.
  const [edits, setEdits] = useState<Record<string, RollStatus>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [newCountry, setNewCountry] = useState("");
  // Unallotted countries the dais has put on the roll but not saved yet.
  const [joined, setJoined] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const addInputRef = useRef<HTMLInputElement>(null);

  const locked = readOnly;
  const saved = Boolean(session?.rollCallSavedAt);

  const rows = useMemo(
    () =>
      [...data.rows, ...data.unallotted.filter((r) => joined.includes(r.portfolioId))]
        .map((r) => ({
          ...r,
          saved: r.status,
          status: edits[r.portfolioId] ?? r.status,
        }))
        .sort((a, b) => a.country.localeCompare(b.country, "en", { sensitivity: "base" })),
    [data.rows, data.unallotted, joined, edits],
  );
  const totals = rollCallTotals(rows);
  const dirty = rows.some((r) => r.status !== r.saved);

  const visible = rows.filter((r) => {
    if (query && !r.country.toLowerCase().includes(query.trim().toLowerCase())) return false;
    if (filter === "present") return r.status !== "absent";
    if (filter === "absent") return r.status === "absent";
    return true;
  });

  /** After the first save, nobody who was present can be marked absent again. */
  function canSet(row: { saved: RollStatus }, status: RollStatus) {
    return !(saved && status === "absent" && row.saved !== "absent");
  }

  function setStatus(portfolioId: string, status: RollStatus) {
    setEdits((prev) => ({ ...prev, [portfolioId]: status }));
    setFeedback(null);
  }

  function markAll(status: RollStatus) {
    const next: Record<string, RollStatus> = {};
    for (const row of rows) if (canSet(row, status)) next[row.portfolioId] = status;
    setEdits((prev) => ({ ...prev, ...next }));
    setFeedback(null);
  }

  function onSave() {
    startTransition(async () => {
      const result = await saveRollCall(
        rows.map((r) => ({ portfolioId: r.portfolioId, status: r.status })),
      );
      setFeedback({
        tone: result.ok ? "ok" : "error",
        text: result.ok ? "Roll call saved." : result.message,
      });
      if (result.ok) {
        setEdits({});
        setJoined([]);
        router.refresh();
      }
    });
  }

  function onAdd(event: React.FormEvent) {
    event.preventDefault();
    const name = newCountry.trim();
    if (!name) {
      addInputRef.current?.focus();
      return;
    }
    const pooled = data.unallotted.find((r) => r.country.toLowerCase() === name.toLowerCase());
    if (pooled) {
      // Already the committee's country, so it only needs a place on the roll.
      setJoined((prev) => [...prev, pooled.portfolioId]);
      setStatus(pooled.portfolioId, "present");
      setFeedback({
        tone: "ok",
        text: `${pooled.country} added as present. Save the roll call to keep it.`,
      });
      setNewCountry("");
      setAdding(false);
      return;
    }
    startTransition(async () => {
      const result = await addFloorMember(name);
      setFeedback({ tone: result.ok ? "ok" : "error", text: result.message });
      if (result.ok) {
        setNewCountry("");
        setAdding(false);
        router.refresh();
      }
    });
  }

  const badgeText = saved ? "Roll call taken" : "Roll call not taken";

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section
        aria-labelledby="rollcall-heading"
        className="flex flex-col justify-between gap-6 border-b border-(--dais-outline-variant)/50 pb-6 md:flex-row md:items-center"
      >
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                daisType.labelSm,
                "uppercase tracking-widest text-(--dais-on-surface-variant)",
              )}
            >
              {committeeName} · Roll Call
            </span>
            <span
              className={cn(
                daisType.labelSm,
                "inline-flex items-center gap-1 rounded-full bg-(--dais-secondary-container) px-2 py-1 text-(--dais-on-secondary-container)",
              )}
            >
              <LiveDot className="size-3" />
              <span>{badgeText}</span>
            </span>
            {session?.rollCallSavedAt && (
              <span className={cn(daisType.labelSm, "text-(--dais-on-surface-variant)")}>
                Saved {timeOf(session.rollCallSavedAt)} · late arrivals are timed
              </span>
            )}
          </div>
          <h1 id="rollcall-heading" className={cn(daisType.displayLg, "text-(--dais-primary)")}>
            Committee Roll Call
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 md:shrink-0">
          {!locked && (
            <button
              type="button"
              onClick={onSave}
              disabled={pending}
              className={cn(
                daisType.labelLg,
                daisFocus,
                "inline-flex items-center justify-center gap-1 rounded-full bg-(--dais-primary) px-6 py-2 text-(--dais-on-primary)",
                "transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-60",
              )}
            >
              <Check className="size-[18px]" />
              {pending ? "Saving…" : dirty || !saved ? "Save roll call" : "Saved"}
            </button>
          )}
        </div>
      </section>

      {/* Totals and thresholds */}
      <section
        aria-label="Roll call totals and voting thresholds"
        className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-3 lg:grid-cols-6"
      >
        {[
          { label: "Total Allotments", value: totals.total },
          { label: "Present", value: totals.present },
          { label: "Present & Voting", value: totals.presentVoting },
          { label: "Absent", value: totals.absent, muted: true },
          { label: "Simple Majority", value: totals.simple, tinted: true },
          { label: "2/3 Majority", value: totals.twoThirds, tinted: true },
        ].map((stat) => (
          <div
            key={stat.label}
            className={cn(
              "flex h-full flex-col justify-between gap-1 rounded-[16px] border border-(--dais-outline-variant) p-4",
              stat.tinted ? "bg-(--dais-stat-tint)" : "bg-(--dais-card)",
            )}
          >
            <span
              className={cn(
                daisType.labelSm,
                "uppercase tracking-wider text-(--dais-on-surface-variant)",
              )}
            >
              {stat.label}
            </span>
            <span
              className={cn(
                daisType.headlineLg,
                "tabular-nums",
                stat.muted ? "text-(--dais-on-surface-variant)" : "text-(--dais-primary)",
              )}
            >
              {stat.value}
            </span>
          </div>
        ))}
      </section>

      {/* Toolbar */}
      <section
        aria-label="Filter and bulk actions"
        className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center"
      >
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative max-w-sm min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-(--dais-on-surface-variant)" />
            <label className="sr-only" htmlFor="country-search">
              Filter countries
            </label>
            <input
              id="country-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter countries..."
              className={cn(fieldBase, "w-full bg-(--dais-card) py-2 pr-4 pl-11")}
            />
          </div>

          <div
            role="group"
            aria-label="Filter by attendance status"
            className="inline-flex items-center rounded-full border border-(--dais-outline-variant) bg-(--dais-surface-low) p-1"
          >
            {(["all", "present", "absent"] as Filter[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  pillBase,
                  daisFocus,
                  filter === key
                    ? "bg-(--dais-primary) text-(--dais-on-primary)"
                    : "text-(--dais-on-surface-variant) hover:text-(--dais-on-surface)",
                )}
              >
                {key === "all" ? "All" : key === "present" ? "Present" : "Absent"}
              </button>
            ))}
          </div>
        </div>

        {!locked && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={quietButton} onClick={() => markAll("present")}>
              Mark all Present
            </button>
            <button
              type="button"
              className={quietButton}
              onClick={() => markAll("absent")}
              disabled={saved}
              title={saved ? "Roll call is saved: present delegations stay present." : undefined}
            >
              Mark all Absent
            </button>
            <button
              type="button"
              aria-expanded={adding}
              aria-controls="add-allotment-form"
              onClick={() => {
                setAdding((a) => !a);
                window.setTimeout(() => addInputRef.current?.focus(), 0);
              }}
              className={cn(
                daisType.labelSm,
                daisFocus,
                "inline-flex items-center gap-1 rounded-full border border-(--dais-primary)/40 bg-(--dais-secondary-container)/40 px-4 py-2 text-(--dais-primary)",
                "transition-colors duration-150 ease-out hover:bg-(--dais-secondary-container)/70",
              )}
            >
              <Plus className="size-4" />
              Add allotment
            </button>
          </div>
        )}
      </section>

      {adding && !locked && (
        <form
          id="add-allotment-form"
          onSubmit={onAdd}
          className="flex flex-wrap items-center gap-2 rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface-low) p-4"
        >
          <label className="sr-only" htmlFor="new-country-input">
            Country or portfolio name
          </label>
          <input
            ref={addInputRef}
            id="new-country-input"
            type="text"
            value={newCountry}
            onChange={(e) => setNewCountry(e.target.value)}
            maxLength={80}
            placeholder="Country or portfolio name (e.g., Germany)"
            className={cn(fieldBase, "min-w-[200px] flex-1 bg-(--dais-card) px-4 py-2")}
          />
          <button
            type="submit"
            disabled={pending}
            className={cn(
              daisType.labelSm,
              daisFocus,
              "rounded-full bg-(--dais-primary) px-6 py-2 text-(--dais-on-primary) disabled:opacity-60",
            )}
          >
            Add to committee
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              setNewCountry("");
            }}
            className={cn(
              daisType.labelSm,
              daisFocus,
              "rounded-full px-4 py-2 text-(--dais-on-surface-variant)",
            )}
          >
            Cancel
          </button>
        </form>
      )}

      <p
        role="status"
        className={cn(
          daisType.bodyMd,
          "rounded-[16px] px-4 py-2",
          !feedback && !readOnly && "hidden",
          feedback?.tone === "error"
            ? "bg-(--dais-error-container) text-(--dais-on-error-container)"
            : "bg-(--dais-secondary-container) text-(--dais-primary)",
        )}
      >
        {feedback?.text ??
          (readOnly
            ? "View only. Executive Board accounts can see the roll call; the committee's dais takes it."
            : "")}
      </p>

      {/* Allotments */}
      <section
        aria-label="Committee allotments"
        className="overflow-hidden rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-card)"
      >
        <div className="grid grid-cols-12 items-center border-b border-(--dais-outline-variant)/60 bg-(--dais-table-head) px-6 py-2">
          <span
            className={cn(
              daisType.labelSm,
              "col-span-6 uppercase tracking-wider text-(--dais-on-surface-variant) sm:col-span-7",
            )}
          >
            Allotment
          </span>
          <span
            className={cn(
              daisType.labelSm,
              "col-span-6 text-right uppercase tracking-wider text-(--dais-on-surface-variant) sm:col-span-5",
            )}
          >
            Attendance Status
          </span>
        </div>

        <div className="divide-y divide-(--dais-outline-variant)/40">
          {visible.length === 0 && (
            <div
              className={cn(
                daisType.bodyMd,
                "px-6 py-8 text-center text-(--dais-on-surface-variant)",
              )}
            >
              {rows.length === 0
                ? "No country in this committee has a confirmed allotment yet. Add one with Add allotment."
                : "No allotments match your current filter."}
            </div>
          )}

          {visible.map((row) => (
            <div
              key={row.portfolioId}
              className="flex flex-col justify-between gap-2 px-6 py-4 transition-colors duration-150 hover:bg-(--dais-row-hover) sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 items-center gap-4">
                <CountryFlag country={row.country} />
                <div className="flex min-w-0 flex-col">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[16px]/[24px] text-(--dais-on-surface)">
                      {row.country}
                    </span>
                    {row.addedByDais && (
                      <span
                        className={cn(
                          daisType.labelSm,
                          "rounded-full bg-(--dais-surface-container) px-2 py-0.5 text-(--dais-on-surface-variant)",
                        )}
                      >
                        {row.isObserver ? "Observer" : "Added by dais"}
                      </span>
                    )}
                    {row.arrivedLateAt && (
                      <span className={cn(daisType.labelSm, "text-(--dais-on-surface-variant)")}>
                        Arrived {timeOf(row.arrivedLateAt)}
                      </span>
                    )}
                    {row.status !== row.saved && (
                      <span
                        className={cn(daisType.labelSm, "text-(--dais-on-surface-variant) italic")}
                      >
                        Unsaved
                      </span>
                    )}
                  </span>
                  {row.delegateNames.length > 0 && (
                    <span
                      className={cn(daisType.bodyMd, "truncate text-(--dais-on-surface-variant)")}
                    >
                      {row.delegateNames.join(" & ")}
                    </span>
                  )}
                </div>
              </div>

              <div
                role="radiogroup"
                aria-label={`${row.country} attendance`}
                className="inline-flex items-center self-start rounded-full border border-(--dais-outline-variant)/70 bg-(--dais-surface-low) p-1 sm:self-auto"
              >
                {ROLL_STATUSES.map((status) => {
                  const active = row.status === status;
                  const disabled = locked || !canSet(row, status);
                  return (
                    <button
                      key={status}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={disabled}
                      onClick={() => setStatus(row.portfolioId, status)}
                      className={cn(
                        statusButtonClass(active, status),
                        daisFocus,
                        disabled && "cursor-not-allowed",
                        disabled && !active && "opacity-50",
                        locked && active && "opacity-80",
                      )}
                    >
                      {ROLL_STATUS_LABELS[status]}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
