"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startDaisSession } from "@/lib/dais/roll-call-actions";
import { cn } from "@/lib/utils";
import { SessionButtons, SessionPill } from "./SessionControls";
import { daisType } from "./styles";

type Props = {
  conferenceLabel: string;
  committeeName: string;
  subline: string;
  sessionNumber: number | null;
  sessionOpen: boolean;
  readOnly: boolean;
  /** A problem loading the floor, shown under the agenda line. */
  notice?: string | null;
};

/**
 * Committee name, agenda line and the session controls. "Start new session"
 * locks the open session and opens the next one, so it asks once to confirm.
 */
export function CommitteeHeader({
  conferenceLabel,
  committeeName,
  subline,
  sessionNumber,
  sessionOpen,
  readOnly,
  notice = null,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onStart() {
    if (!confirming) {
      setConfirming(true);
      window.setTimeout(() => setConfirming(false), 5000);
      return;
    }
    setConfirming(false);
    startTransition(async () => {
      const result = await startDaisSession();
      setError(result.ok ? null : result.message);
      if (result.ok) router.refresh();
    });
  }

  let startLabel = sessionNumber ? "Start new session" : "Start Session 1";
  if (confirming) {
    startLabel = sessionOpen ? `Lock Session ${sessionNumber} and start new?` : "Start a new session?";
  }

  return (
    <section
      aria-labelledby="committee-heading"
      className="flex shrink-0 flex-col justify-between gap-6 border-b border-(--dais-outline-variant)/50 pb-6 md:flex-row md:items-center"
    >
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              daisType.labelSm,
              "uppercase tracking-widest text-(--dais-on-surface-variant)",
            )}
          >
            {conferenceLabel} · Dais Console
          </span>
          <SessionPill number={sessionNumber ?? 0} open={sessionOpen} />
        </div>

        <h1
          id="committee-heading"
          className={cn(daisType.displayLg, "text-balance text-(--dais-primary)")}
        >
          {committeeName}
        </h1>

        <p className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>{subline}</p>
        {(error ?? notice) && (
          <p role="alert" className={cn(daisType.bodyMd, "text-(--dais-error)")}>
            {error ?? notice}
          </p>
        )}
      </div>

      <SessionButtons
        onStart={readOnly ? undefined : onStart}
        pending={pending}
        startLabel={startLabel}
        confirming={confirming}
      />
    </section>
  );
}
