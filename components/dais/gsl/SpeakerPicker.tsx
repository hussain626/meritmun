"use client";

import { useId, useMemo, useState, type RefObject } from "react";
import { Check } from "@/components/icons/Check";
import { Close } from "@/components/icons/Close";
import { Search } from "@/components/icons/Search";
import type { GslDelegation } from "@/lib/dais/gsl-types";
import { ROLL_STATUS_LABELS } from "@/lib/dais/roll-call-types";
import { cn } from "@/lib/utils";
import { CountryFlag } from "../CountryFlag";
import { daisFocus, daisType } from "../styles";

type SpeakerPickerProps = {
  dialogRef: RefObject<HTMLDialogElement | null>;
  title: string;
  description: string;
  delegations: GslDelegation[];
  /** Delegations that can't be picked, with the reason shown on their row. */
  unavailable: Map<string, string>;
  /** Several at once (adding to the queue) or exactly one (a yield). */
  multiple: boolean;
  confirmLabel: (count: number) => string;
  pending: boolean;
  error: string | null;
  onConfirm: (portfolioIds: string[]) => void;
};

/**
 * A searchable list of the delegations present this session, with flags.
 * Rows are toggle buttons; the order they are picked in is kept, so adding
 * several speakers queues them in that order.
 */
export function SpeakerPicker({
  dialogRef,
  title,
  description,
  delegations,
  unavailable,
  multiple,
  confirmLabel,
  pending,
  error,
  onConfirm,
}: SpeakerPickerProps) {
  const titleId = useId();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? delegations.filter((d) => d.country.toLowerCase().includes(q)) : delegations;
  }, [delegations, query]);

  function toggle(id: string) {
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((p) => p !== id);
      return multiple ? [...prev, id] : [id];
    });
  }

  function close() {
    dialogRef.current?.close();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // Start fresh each time it opens.
      onClose={() => {
        setQuery("");
        setPicked([]);
      }}
      className="dais-dialog m-auto hidden max-h-[min(720px,calc(100dvh-4rem))] w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface) p-0 text-(--dais-on-surface) shadow-2xl open:flex"
    >
      <div className="flex items-start justify-between gap-4 border-b border-(--dais-outline-variant)/60 px-8 pt-8 pb-4">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className={cn(daisType.headlineMd, "text-(--dais-primary)")}>
            {title}
          </h2>
          <p className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>{description}</p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className={cn(
            daisFocus,
            "grid size-8 shrink-0 place-items-center rounded-full border border-(--dais-outline-variant) text-(--dais-on-surface-variant) hover:bg-(--dais-surface-container) hover:text-(--dais-on-surface)",
          )}
        >
          <Close className="size-[18px]" />
        </button>
      </div>

      <div className="px-8 pt-4">
        <label className="relative block">
          <span className="sr-only">Search delegations</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-(--dais-on-surface-variant)" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search delegations…"
            className={cn(
              daisType.bodyMd,
              "w-full rounded-full border border-(--dais-outline-variant) bg-(--dais-surface-low) py-2 pr-4 pl-11 text-(--dais-on-surface) placeholder:text-(--dais-on-surface-variant)/60",
              "focus:border-(--dais-primary) focus:ring-1 focus:ring-(--dais-primary) focus:outline-none",
            )}
          />
        </label>
      </div>

      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-8 py-4">
        {shown.length === 0 && (
          <li className={cn(daisType.bodyMd, "py-8 text-center text-(--dais-on-surface-variant)")}>
            {delegations.length === 0
              ? "No delegation is marked present yet. Take the roll call first."
              : "No delegation matches that search."}
          </li>
        )}
        {shown.map((d) => {
          const reason = unavailable.get(d.portfolioId);
          const order = picked.indexOf(d.portfolioId);
          const isPicked = order >= 0;
          return (
            <li key={d.portfolioId}>
              <button
                type="button"
                disabled={Boolean(reason)}
                aria-pressed={isPicked}
                onClick={() => toggle(d.portfolioId)}
                className={cn(
                  daisFocus,
                  "flex w-full items-center gap-4 rounded-[12px] border px-4 py-2 text-left transition-colors duration-150 ease-out",
                  isPicked
                    ? "border-(--dais-primary) bg-(--dais-secondary-container)"
                    : "border-transparent hover:border-(--dais-outline-variant) hover:bg-(--dais-surface-low)",
                  "disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-transparent disabled:hover:bg-transparent",
                )}
              >
                <CountryFlag country={d.country} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn(daisType.labelLg, "truncate text-(--dais-on-surface)")}>
                    {d.country}
                  </span>
                  <span className={cn(daisType.labelSm, "text-(--dais-on-surface-variant)")}>
                    {reason ?? ROLL_STATUS_LABELS[d.status]}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    daisType.labelSm,
                    "grid size-6 shrink-0 place-items-center rounded-full border tabular-nums",
                    isPicked
                      ? "border-(--dais-primary) bg-(--dais-primary) text-(--dais-on-primary)"
                      : "border-(--dais-outline-variant) text-transparent",
                  )}
                >
                  {isPicked ? multiple ? order + 1 : <Check className="size-3.5" /> : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-(--dais-outline-variant)/60 px-8 py-4">
        <p
          role={error ? "alert" : undefined}
          className={cn(
            daisType.bodyMd,
            error ? "text-(--dais-error)" : "text-(--dais-on-surface-variant)",
          )}
        >
          {error ??
            (multiple
              ? picked.length
                ? `${picked.length} selected · queued in the order picked`
                : "Pick one or more delegations."
              : picked.length
                ? "1 selected"
                : "Pick a delegation.")}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={close}
            className={cn(
              daisType.labelLg,
              daisFocus,
              "rounded-full border border-(--dais-outline-variant) px-6 py-2 text-(--dais-on-surface-variant) hover:text-(--dais-on-surface)",
            )}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={picked.length === 0 || pending}
            onClick={() => onConfirm(picked)}
            className={cn(
              daisType.labelLg,
              daisFocus,
              "rounded-full bg-(--dais-primary) px-6 py-2 text-(--dais-on-primary) transition-opacity duration-150 ease-out hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
            )}
          >
            {pending ? "Saving…" : confirmLabel(picked.length)}
          </button>
        </div>
      </div>
    </dialog>
  );
}
