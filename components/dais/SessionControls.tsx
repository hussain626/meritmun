"use client";

import { LiveDot } from "@/components/icons/LiveDot";
import { Plus } from "@/components/icons/Plus";
import { cn } from "@/lib/utils";
import { daisFocus, daisType } from "./styles";

/** Session pill and the start-session button, used by CommitteeHeader. */

export function SessionPill({ number, open }: { number: number; open: boolean }) {
  return (
    <span
      className={cn(
        daisType.labelSm,
        "inline-flex items-center gap-1 rounded-full bg-(--dais-secondary-container) px-2 py-1 text-(--dais-on-secondary-container)",
      )}
    >
      <LiveDot className="size-3" />
      <span>{open ? `Session ${number} · Active` : "No open session"}</span>
    </span>
  );
}

type SessionButtonsProps = {
  /** Omitted for view-only accounts, which hides the button. */
  onStart?: () => void;
  pending?: boolean;
  startLabel?: string;
  confirming?: boolean;
};

export function SessionButtons({
  onStart,
  pending = false,
  startLabel = "Start new session",
  confirming = false,
}: SessionButtonsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 md:shrink-0">
      {onStart && (
        <button
          type="button"
          onClick={onStart}
          disabled={pending}
          className={cn(
            daisType.labelLg,
            daisFocus,
            "inline-flex items-center justify-center gap-1 rounded-full px-6 py-2",
            "transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-60",
            confirming
              ? "border border-(--dais-error)/60 bg-(--dais-error-container)/25 text-(--dais-error)"
              : "bg-(--dais-primary) text-(--dais-on-primary)",
          )}
        >
          <Plus className="size-[18px]" />
          {pending ? "Starting…" : startLabel}
        </button>
      )}
    </div>
  );
}
