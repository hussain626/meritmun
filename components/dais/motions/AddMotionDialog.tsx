"use client";

import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { ChevronDown } from "@/components/icons/ChevronDown";
import { Close } from "@/components/icons/Close";
import type { GslDelegation } from "@/lib/dais/gsl-types";
import { addMotion } from "@/lib/dais/motions-actions";
import {
  MOTION_KINDS,
  MOTION_KIND_LABELS,
  maxSpeakers,
  type MotionKind,
} from "@/lib/dais/motions-types";
import { cn } from "@/lib/utils";
import { CountryFlag } from "../CountryFlag";
import { SpeakerPicker } from "../gsl/SpeakerPicker";
import { daisFocus, daisType } from "../styles";

type Props = {
  dialogRef: RefObject<HTMLDialogElement | null>;
  sessionId: string;
  eligible: GslDelegation[];
  onSaved: (message: string) => void;
};

const field = cn(
  daisType.bodyMd,
  "w-full rounded-[8px] border border-(--dais-outline-variant) bg-(--dais-surface-low) px-4 py-2 text-(--dais-on-surface)",
  "placeholder:text-(--dais-on-surface-variant)/60 focus:border-(--dais-primary) focus:ring-1 focus:ring-(--dais-primary) focus:outline-none",
);

/** "Log Floor Motion": type, who raised it (with flags), times and topic. */
export function AddMotionDialog({
  dialogRef,
  sessionId,
  eligible,
  onSaved,
}: Props) {
  const titleId = useId();
  const pickerRef = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<MotionKind>("mod");
  const [proposerId, setProposerId] = useState<string | null>(null);
  const [totalMinutes, setTotalMinutes] = useState("10");
  const [speakerSeconds, setSpeakerSeconds] = useState("45");
  const [topic, setTopic] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const proposer = eligible.find((d) => d.portfolioId === proposerId) ?? null;
  const max = maxSpeakers(Number(totalMinutes) * 60, Number(speakerSeconds));

  function reset() {
    setKind("mod");
    setProposerId(null);
    setTotalMinutes("10");
    setSpeakerSeconds("45");
    setTopic("");
    setError(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    const result = await addMotion({
      sessionId,
      kind,
      proposerId,
      // A substantive motion with no topic is named after its type.
      topic: topic.trim() || MOTION_KIND_LABELS[kind],
      totalMinutes: kind === "other" ? null : Number(totalMinutes),
      speakerSeconds: kind === "mod" ? Number(speakerSeconds) : null,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    dialogRef.current?.close();
    onSaved(result.message);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // React passes the inner picker's close event up too: only reset for this dialog.
      onClose={(e) => {
        if (e.target === e.currentTarget) reset();
      }}
      className="dais-dialog m-auto w-[calc(100%-2rem)] max-w-lg rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface) p-8 text-(--dais-on-surface) shadow-2xl"
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-2">
          <h2
            id={titleId}
            className={cn(daisType.headlineMd, "text-(--dais-primary)")}
          >
            Log Floor Motion
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close"
            className={cn(
              daisFocus,
              "grid size-8 place-items-center rounded-full border border-(--dais-outline-variant) text-(--dais-on-surface-variant) hover:bg-(--dais-surface-container) hover:text-(--dais-on-surface)",
            )}
          >
            <Close className="size-[18px]" />
          </button>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1">
            <legend className={cn(daisType.labelLg, "mb-1")}>
              Motion Type
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {MOTION_KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                  className={cn(
                    daisType.labelSm,
                    daisFocus,
                    "rounded-[8px] border px-4 py-2 text-left transition-colors duration-150 ease-out",
                    kind === k
                      ? "border-(--dais-primary) bg-(--dais-secondary-container) text-(--dais-on-secondary-container)"
                      : "border-(--dais-outline-variant) text-(--dais-on-surface-variant) hover:text-(--dais-on-surface)",
                  )}
                >
                  {MOTION_KIND_LABELS[k]}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-1">
            <span className={daisType.labelLg}>Who Raised It</span>
            <button
              type="button"
              onClick={() => pickerRef.current?.showModal()}
              className={cn(
                field,
                daisFocus,
                "flex items-center gap-2 text-left",
              )}
            >
              {proposer ? (
                <>
                  <CountryFlag country={proposer.country} size="sm" />
                  <span className="flex-1 truncate">{proposer.country}</span>
                </>
              ) : (
                <span className="flex-1 text-(--dais-on-surface-variant)/80">
                  Pick a present delegation…
                </span>
              )}
              <ChevronDown className="size-4 text-(--dais-on-surface-variant)" />
            </button>
          </div>

          {kind !== "other" && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className={daisType.labelLg}>Total Time (minutes)</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  required
                  value={totalMinutes}
                  onChange={(e) => setTotalMinutes(e.target.value)}
                  className={cn(field, "tabular-nums")}
                />
              </label>
              {kind === "mod" && (
                <label className="flex flex-col gap-1">
                  <span className={daisType.labelLg}>
                    Speaker Time (seconds)
                  </span>
                  <input
                    type="number"
                    min={15}
                    max={300}
                    step={15}
                    required
                    value={speakerSeconds}
                    onChange={(e) => setSpeakerSeconds(e.target.value)}
                    className={cn(field, "tabular-nums")}
                  />
                </label>
              )}
            </div>
          )}

          {kind === "mod" && max && (
            <p
              className={cn(
                daisType.labelSm,
                "text-(--dais-on-surface-variant)",
              )}
            >
              Auto-calculated: {max} max speakers
            </p>
          )}

          <label className="flex flex-col gap-1">
            <span className={daisType.labelLg}>
              {kind === "other" ? "Motion" : "Topic"}
            </span>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={200}
              placeholder={
                kind === "other"
                  ? "e.g., Motion to move into voting procedure"
                  : "Enter caucus topic…"
              }
              className={field}
            />
          </label>

          {error && (
            <p
              role="alert"
              className={cn(daisType.bodyMd, "text-(--dais-error)")}
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className={cn(
                daisType.labelLg,
                daisFocus,
                "rounded-full border border-(--dais-outline-variant) px-6 py-2 text-(--dais-on-surface-variant) hover:text-(--dais-on-surface)",
              )}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={cn(
                daisType.labelLg,
                daisFocus,
                "rounded-full bg-(--dais-primary) px-6 py-2 text-(--dais-on-primary) hover:opacity-90 disabled:opacity-60",
              )}
            >
              {saving ? "Saving…" : "Add to Floor"}
            </button>
          </div>
        </form>
      </div>

      <SpeakerPicker
        dialogRef={pickerRef}
        title="Who raised the motion?"
        description="Delegations marked present on this session’s roll call."
        delegations={eligible}
        unavailable={new Map()}
        multiple={false}
        confirmLabel={() => "Choose"}
        pending={false}
        error={null}
        onConfirm={([id]) => {
          setProposerId(id ?? null);
          pickerRef.current?.close();
        }}
      />
    </dialog>
  );
}
