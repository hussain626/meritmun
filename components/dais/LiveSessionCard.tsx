"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "@/components/icons/ArrowRight";
import { Pause } from "@/components/icons/Pause";
import { Play } from "@/components/icons/Play";
import type { LiveCaucus } from "@/lib/dais/dashboard";
import { cn } from "@/lib/utils";
import { daisFocus, daisType } from "./styles";

function formatClock(totalS: number) {
  const m = String(Math.floor(totalS / 60)).padStart(2, "0");
  const s = String(totalS % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function describe(live: LiveCaucus) {
  const parts = [`${Math.round(live.totalTimeS / 60)} minutes total`];
  if (live.speakingTimeS) parts.push(`${live.speakingTimeS} seconds per speaker`);
  parts.push(`Proposed by ${live.proposedBy}`);
  return parts.join(" · ");
}

/**
 * The "stage" card: what is happening on the floor right now and its clock.
 * The countdown is local for now; phase 3 drives it from the timer RPCs
 * (database clock) so every dais laptop shows the same time.
 */
export function LiveSessionCard({ live }: { live: LiveCaucus | null }) {
  const [remaining, setRemaining] = useState(live?.remainingS ?? 0);
  const [running, setRunning] = useState(Boolean(live?.running));

  // A clock at 00:00 is stopped, whatever the button last said.
  const ticking = running && remaining > 0;

  useEffect(() => {
    if (!ticking) return;
    const id = window.setInterval(() => {
      setRemaining((r) => Math.max(0, r - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [ticking]);

  return (
    <div className="relative flex flex-col justify-between gap-8 overflow-hidden rounded-[16px] border border-(--dais-stage-border) bg-(--dais-stage-bg) p-8 text-(--dais-stage-fg) lg:col-span-7">
      {/* Architectural stepped notch, top right */}
      <div
        aria-hidden="true"
        className="absolute top-0 right-0 h-12 w-16 rounded-bl-[16px] bg-(--dais-surface)"
      />

      <div className="flex flex-col gap-4 pr-12">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(daisType.labelSm, "uppercase tracking-widest text-(--dais-stage-muted)")}
          >
            Live Session Status
          </span>
          {live && (
            <span
              className={cn(
                daisType.labelSm,
                "rounded-full bg-(--dais-stage-chip-bg) px-2 py-1 text-(--dais-stage-chip-fg)",
              )}
            >
              {live.kind}
            </span>
          )}
        </div>

        <h2 className={cn(daisType.headlineLg, "text-balance text-(--dais-stage-heading)")}>
          {live ? live.topic : "Nothing on the floor"}
        </h2>

        <p className={cn(daisType.bodyMd, "text-(--dais-stage-muted)")}>
          {live
            ? describe(live)
            : "Open the GSL or raise a motion to start the floor."}
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-6 border-t border-(--dais-stage-rule) pt-4">
        <div className="flex flex-col gap-1">
          <span
            className={cn(daisType.labelSm, "uppercase tracking-wider text-(--dais-stage-muted)")}
          >
            Active Timer
          </span>
          <div className="flex items-center gap-4">
            <span
              role="timer"
              aria-live="off"
              className={cn(daisType.displayLg, "tabular-nums text-(--dais-stage-heading)")}
            >
              {formatClock(remaining)}
            </span>
            {live && (
              <button
                type="button"
                onClick={() => remaining > 0 && setRunning(!ticking)}
                aria-label={ticking ? "Pause caucus timer" : "Resume caucus timer"}
                className={cn(
                  daisFocus,
                  "grid size-10 place-items-center rounded-full bg-(--dais-stage-ctl-bg) text-(--dais-stage-fg)",
                  "transition-colors duration-150 ease-out hover:bg-(--dais-stage-ctl-hover)",
                )}
              >
                {ticking ? <Pause className="size-[18px]" /> : <Play className="size-[18px]" />}
              </button>
            )}
          </div>
        </div>

        <Link
          href={live ? "/dais/motions" : "/dais/gsl"}
          className={cn(
            daisType.labelLg,
            daisFocus,
            "inline-flex items-center gap-1 rounded-full bg-(--dais-stage-btn-bg) px-6 py-2 text-(--dais-stage-btn-fg)",
            "transition-opacity duration-150 ease-out hover:opacity-90",
          )}
        >
          {live ? "Jump to caucus" : "Open GSL"}
          <ArrowRight className="size-[18px]" />
        </Link>
      </div>
    </div>
  );
}
