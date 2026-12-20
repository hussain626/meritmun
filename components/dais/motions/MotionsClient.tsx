"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowRight } from "@/components/icons/ArrowRight";
import { Close } from "@/components/icons/Close";
import { LiveDot } from "@/components/icons/LiveDot";
import { Pause } from "@/components/icons/Pause";
import { Play } from "@/components/icons/Play";
import { Plus } from "@/components/icons/Plus";
import { Restart } from "@/components/icons/Restart";
import {
  addModSpeakers,
  endCaucus,
  launchMotion,
  nextModSpeaker,
  removeModSpeaker,
  setMotionStatus,
} from "@/lib/dais/motions-actions";
import {
  MOTION_KIND_LABELS,
  maxSpeakers,
  motionParams,
  type ModSpeaker,
  type Motion,
  type MotionsData,
} from "@/lib/dais/motions-types";
import type { DaisActionResult } from "@/lib/dais/roll-call-types";
import { cn } from "@/lib/utils";
import { CountryFlag } from "../CountryFlag";
import { SpeakerPicker } from "../gsl/SpeakerPicker";
import { daisFocus, daisType } from "../styles";
import { AddMotionDialog } from "./AddMotionDialog";

type Props = {
  committeeName: string;
  data: MotionsData;
  readOnly: boolean;
};

type Notice = { tone: "ok" | "error"; text: string } | null;

function clock(totalS: number) {
  const m = String(Math.floor(totalS / 60)).padStart(2, "0");
  const s = String(totalS % 60).padStart(2, "0");
  return `${m}:${s}`;
}

const displayXl =
  "text-[32px]/[38px] tracking-[-0.5px] font-semibold md:text-[88px]/[92px] md:tracking-[-2px]";

const stageGhost = cn(
  daisType.labelSm,
  daisFocus,
  "inline-flex items-center gap-1 rounded-full border border-(--dais-stage-rule) px-4 py-1 text-(--dais-stage-fg)",
  "transition-colors duration-150 ease-out hover:bg-(--dais-stage-ctl-bg) disabled:cursor-not-allowed disabled:opacity-50",
);
const stageSolid = cn(
  daisType.labelSm,
  daisFocus,
  "inline-flex items-center gap-1 rounded-full bg-(--dais-stage-btn-bg) px-4 py-1 text-(--dais-stage-btn-fg)",
  "transition-opacity duration-150 ease-out hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
);

/** A countdown that runs on this laptop and restarts when `resetKey` changes. */
function useCountdown(durationS: number, resetKey: string) {
  const [remaining, setRemaining] = useState(durationS);
  const [running, setRunning] = useState(false);
  const [key, setKey] = useState(resetKey);
  if (key !== resetKey) {
    setKey(resetKey);
    setRemaining(durationS);
    setRunning(false);
  }
  const ticking = running && remaining > 0;
  useEffect(() => {
    if (!ticking) return;
    const id = window.setInterval(
      () => setRemaining((r) => Math.max(0, r - 1)),
      1000,
    );
    return () => window.clearInterval(id);
  }, [ticking]);
  return {
    remaining,
    ticking,
    toggle: () => remaining > 0 && setRunning(!ticking),
    reset: () => {
      setRunning(false);
      setRemaining(durationS);
    },
  };
}

export function MotionsClient({ committeeName, data, readOnly }: Props) {
  const router = useRouter();
  const { session, motions, live, modSpeakers, eligible } = data;
  const canRun = !readOnly && session?.status === "open";

  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();
  const addMotionRef = useRef<HTMLDialogElement>(null);

  function act(task: () => Promise<DaisActionResult>) {
    setNotice(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) {
        setNotice({ tone: "error", text: result.message });
        return;
      }
      if (result.message) setNotice({ tone: "ok", text: result.message });
      router.refresh();
    });
  }

  const badgeText = session
    ? `Session ${session.number} · ${session.status === "open" ? "Active" : "Locked"}`
    : "No session yet";

  return (
    <div className="flex flex-1 flex-col gap-8">
      <section
        aria-labelledby="motions-heading"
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
              {committeeName} · Floor Motions
            </span>
            <span
              className={cn(
                daisType.labelSm,
                "inline-flex items-center gap-1 rounded-full bg-(--dais-secondary-container) px-2 py-1 text-(--dais-on-secondary-container)",
              )}
            >
              <LiveDot className="size-3" />
              {badgeText}
            </span>
          </div>
          <h1
            id="motions-heading"
            className={cn(daisType.displayLg, "text-(--dais-primary)")}
          >
            Motions &amp; Caucuses
          </h1>
        </div>
        <button
          type="button"
          disabled={!canRun}
          onClick={() => addMotionRef.current?.showModal()}
          className={cn(
            daisType.labelLg,
            daisFocus,
            "inline-flex shrink-0 items-center justify-center gap-1 self-start rounded-full bg-(--dais-primary) px-6 py-2 text-(--dais-on-primary) md:self-auto",
            "transition-opacity duration-150 ease-out hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
          )}
        >
          <Plus className="size-[18px]" />
          Add Motion
        </button>
      </section>

      {notice && (
        <p
          role="status"
          className={cn(
            daisType.bodyMd,
            "-mt-4 rounded-[12px] border px-4 py-2",
            notice.tone === "error"
              ? "border-(--dais-error) bg-(--dais-error-container)/40 text-(--dais-on-error-container)"
              : "border-(--dais-outline-variant) bg-(--dais-surface-low) text-(--dais-on-surface)",
          )}
        >
          {notice.text}
        </p>
      )}

      {!session && (
        <p
          className={cn(
            daisType.bodyMd,
            "rounded-[12px] border border-(--dais-outline-variant) bg-(--dais-surface-low) px-4 py-2 text-(--dais-on-surface-variant)",
          )}
        >
          No session is open. Start one from the dashboard and take the roll
          call, then log motions here.
        </p>
      )}

      <section className="grid grid-cols-1 items-stretch gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-12">
        {/* Motions floor list */}
        <div className="flex min-h-0 flex-col gap-4 rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface-low) p-6 md:p-8 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-(--dais-outline-variant)/50 pb-2">
            <div>
              <h2
                className={cn(daisType.headlineMd, "text-(--dais-on-surface)")}
              >
                Motions Floor List
              </h2>
              <p
                className={cn(
                  daisType.bodyMd,
                  "text-(--dais-on-surface-variant)",
                )}
              >
                Vote Pass / Fail and launch the winning caucus.
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-(--dais-outline-variant) px-2 py-1 font-mono text-[12px]/[18px] text-(--dais-on-surface-variant)">
              {motions.length} {motions.length === 1 ? "Motion" : "Motions"}
            </span>
          </div>

          {/* Grows with the card; the list scrolls inside it. */}
          <div className="relative lg:min-h-[300px] lg:flex-1">
            <ul className="-mr-2 flex flex-col gap-2 overflow-y-auto pr-2 lg:absolute lg:inset-0">
              {motions.length === 0 && (
                <li
                  className={cn(
                    daisType.bodyMd,
                    "py-8 text-center text-(--dais-on-surface-variant)",
                  )}
                >
                  No motions yet. Log one with Add Motion when it is raised.
                </li>
              )}
              {motions.map((m) => (
                <MotionCard
                  key={m.id}
                  motion={m}
                  isLive={live?.id === m.id}
                  canRun={canRun}
                  pending={pending}
                  onStatus={(status) =>
                    act(() => setMotionStatus(m.id, status))
                  }
                  onLaunch={() => act(() => launchMotion(m.id))}
                />
              ))}
            </ul>
          </div>
        </div>

        {/* Active caucus */}
        <div className="relative flex min-h-0 flex-col gap-6 overflow-hidden rounded-[16px] border border-(--dais-stage-border) bg-(--dais-stage-bg) p-8 text-(--dais-stage-fg) lg:col-span-6">
          <div
            aria-hidden="true"
            className="absolute top-0 right-0 h-12 w-16 rounded-bl-[16px] bg-(--dais-surface)"
          />

          <div className="flex flex-col gap-1 pr-12">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  daisType.labelSm,
                  "uppercase tracking-widest text-(--dais-stage-muted)",
                )}
              >
                Active Caucus
              </span>
              {live && (
                <span
                  className={cn(
                    daisType.labelSm,
                    "rounded-full bg-(--dais-stage-chip-bg) px-2 py-1 text-(--dais-stage-chip-fg)",
                  )}
                >
                  {MOTION_KIND_LABELS[live.kind]}
                </span>
              )}
            </div>
            <h2
              className={cn(
                daisType.headlineLg,
                "text-balance text-(--dais-stage-heading)",
              )}
            >
              {live ? live.topic : "Nothing on the floor"}
            </h2>
            <p className={cn(daisType.bodyMd, "text-(--dais-stage-muted)")}>
              {live
                ? [
                    live.proposer ? `Proposed by ${live.proposer}` : null,
                    live.totalS ? `${clock(live.totalS)} total` : null,
                    live.kind === "mod" && live.speakerS
                      ? `${live.speakerS}s per speaker`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : "Pass a caucus motion, then press Launch to run it here."}
            </p>
          </div>

          {live?.kind === "mod" ? (
            <ModCaucus
              key={live.id}
              motion={live}
              speakers={modSpeakers}
              eligible={eligible}
              canRun={canRun}
              pending={pending}
              act={act}
              onAdded={(text) => {
                setNotice({ tone: "ok", text });
                router.refresh();
              }}
            />
          ) : live ? (
            <TotalCaucus key={live.id} totalS={live.totalS ?? 0} />
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <span
                className={cn(
                  displayXl,
                  "tabular-nums text-(--dais-stage-heading)/25",
                )}
              >
                00:00
              </span>
            </div>
          )}

          {live && canRun && (
            <div className="flex justify-end border-t border-(--dais-stage-rule) pt-4">
              <button
                type="button"
                disabled={pending}
                onClick={() => act(() => endCaucus(live.id))}
                className={stageGhost}
              >
                End caucus
              </button>
            </div>
          )}
        </div>
      </section>

      {canRun && session && (
        <AddMotionDialog
          dialogRef={addMotionRef}
          sessionId={session.id}
          eligible={eligible}
          onSaved={(text) => {
            setNotice({ tone: "ok", text });
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function MotionCard({
  motion: m,
  isLive,
  canRun,
  pending,
  onStatus,
  onLaunch,
}: {
  motion: Motion;
  isLive: boolean;
  canRun: boolean;
  pending: boolean;
  onStatus: (status: Motion["status"]) => void;
  onLaunch: () => void;
}) {
  const locked = Boolean(m.launchedAt);
  const voteButton = (active: boolean, tone: "pass" | "fail") =>
    cn(
      daisType.labelSm,
      daisFocus,
      "rounded-full px-4 py-1 transition-colors duration-150 ease-out disabled:cursor-not-allowed",
      active
        ? tone === "pass"
          ? "bg-(--dais-primary) text-(--dais-on-primary)"
          : "bg-(--dais-error-container) text-(--dais-on-error-container)"
        : "border border-(--dais-outline-variant) text-(--dais-on-surface-variant) hover:text-(--dais-on-surface) disabled:opacity-50",
    );

  return (
    <li
      className={cn(
        "flex flex-col gap-2 rounded-[16px] border bg-(--dais-card) p-4",
        isLive ? "border-(--dais-primary)" : "border-(--dais-outline-variant)",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              daisType.labelSm,
              "rounded-full bg-(--dais-secondary-container) px-2 py-1 text-(--dais-on-secondary-container)",
            )}
          >
            {MOTION_KIND_LABELS[m.kind]}
          </span>
          {isLive && (
            <span
              className={cn(
                daisType.labelSm,
                "inline-flex items-center gap-1 text-(--dais-primary)",
              )}
            >
              <LiveDot className="size-3" /> Live
            </span>
          )}
          {m.endedAt && (
            <span
              className={cn(
                daisType.labelSm,
                "text-(--dais-on-surface-variant)",
              )}
            >
              Ended
            </span>
          )}
        </span>
        {m.proposer && (
          <span
            className={cn(
              daisType.labelSm,
              "inline-flex items-center gap-2 text-(--dais-on-surface-variant)",
            )}
          >
            Raised by
            <CountryFlag country={m.proposer} size="sm" />
            {m.proposer}
          </span>
        )}
      </div>
      <span className={cn(daisType.titleLg, "text-(--dais-on-surface)")}>
        {m.topic}
      </span>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="font-mono text-[12px]/[18px] text-(--dais-on-surface-variant)">
          {motionParams(m)}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={m.status === "passed"}
            disabled={!canRun || pending || locked}
            onClick={() =>
              onStatus(m.status === "passed" ? "pending" : "passed")
            }
            className={voteButton(m.status === "passed", "pass")}
          >
            Pass
          </button>
          <button
            type="button"
            aria-pressed={m.status === "failed"}
            disabled={!canRun || pending || locked}
            onClick={() =>
              onStatus(m.status === "failed" ? "pending" : "failed")
            }
            className={voteButton(m.status === "failed", "fail")}
          >
            Fail
          </button>
          {m.status === "passed" && m.kind !== "other" && !m.launchedAt && (
            <button
              type="button"
              disabled={!canRun || pending}
              onClick={onLaunch}
              className={cn(
                daisType.labelSm,
                daisFocus,
                "inline-flex items-center gap-1 rounded-full border border-(--dais-primary) px-4 py-1 text-(--dais-primary)",
                "transition-colors duration-150 ease-out hover:bg-(--dais-secondary-container)/50 disabled:opacity-50",
              )}
            >
              Launch
              <ArrowRight className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/** Moderated caucus: the speaker on the floor, their clock, and the caucus queue. */
function ModCaucus({
  motion,
  speakers,
  eligible,
  canRun,
  pending,
  act,
  onAdded,
}: {
  motion: Motion;
  speakers: ModSpeaker[];
  eligible: MotionsData["eligible"];
  canRun: boolean;
  pending: boolean;
  act: (task: () => Promise<DaisActionResult>) => void;
  onAdded: (message: string) => void;
}) {
  const pickerRef = useRef<HTMLDialogElement>(null);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();

  const current = speakers.find((s) => s.state === "speaking") ?? null;
  const upcoming = speakers.filter((s) => s.state === "upcoming");
  const spokenCount = speakers.filter((s) => s.state === "spoken").length;
  const max = maxSpeakers(motion.totalS, motion.speakerS);
  const speakerClock = useCountdown(
    motion.speakerS ?? 0,
    current?.id ?? "none",
  );

  const unavailable = useMemo(() => {
    const map = new Map<string, string>();
    if (current) map.set(current.portfolioId, "Speaking now");
    upcoming.forEach((s, i) => map.set(s.portfolioId, `In queue · #${i + 1}`));
    return map;
  }, [current, upcoming]);

  const used = spokenCount + (current ? 1 : 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-[16px] border border-(--dais-stage-rule) bg-(--dais-stage-ctl-bg) p-4">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              daisType.labelSm,
              "uppercase tracking-wider text-(--dais-stage-muted)",
            )}
          >
            Mod Speaker{max ? ` · ${used} of ${max}` : ""}
          </span>
          <span
            className={cn(
              daisType.titleLg,
              "inline-flex items-center gap-2 text-(--dais-stage-heading)",
            )}
          >
            {current && <CountryFlag country={current.country} size="sm" />}
            {current?.country ??
              (upcoming.length ? "Call the first speaker" : "Queue is empty")}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span
            role="timer"
            aria-live="off"
            className={cn(
              daisType.displayLg,
              "tabular-nums text-(--dais-stage-heading)",
            )}
          >
            {clock(speakerClock.remaining)}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              disabled={!current || speakerClock.remaining === 0}
              onClick={speakerClock.toggle}
              className={stageSolid}
            >
              {speakerClock.ticking ? (
                <Pause className="size-4" />
              ) : (
                <Play className="size-4" />
              )}
              {speakerClock.ticking ? "Pause" : "Start"}
            </button>
            <button
              type="button"
              disabled={!current}
              onClick={speakerClock.reset}
              className={stageGhost}
            >
              <Restart className="size-4" />
              Reset
            </button>
            <button
              type="button"
              disabled={
                !canRun || pending || (!current && upcoming.length === 0)
              }
              onClick={() => act(() => nextModSpeaker(motion.id))}
              className={stageGhost}
            >
              {current ? "Next" : "Call first"}
              <ArrowRight className="size-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <button
          type="button"
          disabled={!canRun}
          onClick={() => {
            setPickerError(null);
            pickerRef.current?.showModal();
          }}
          className={cn(
            daisType.labelSm,
            daisFocus,
            "flex w-full items-center justify-between gap-2 rounded-full border border-(--dais-stage-rule) py-1 pr-1 pl-4 text-(--dais-stage-muted)",
            "transition-colors duration-150 ease-out hover:text-(--dais-stage-fg) disabled:cursor-not-allowed disabled:opacity-50",
          )}
        >
          Add present delegations to the caucus…
          <span className="inline-flex items-center gap-1 rounded-full bg-(--dais-stage-btn-bg) px-4 py-1 text-(--dais-stage-btn-fg)">
            <Plus className="size-4" />
            Add to Mod
          </span>
        </button>

        <div className="relative min-h-[120px] flex-1">
          <ol className="absolute inset-0 -mr-2 flex flex-col gap-1 overflow-y-auto pr-2">
            {upcoming.length === 0 && (
              <li
                className={cn(
                  daisType.bodyMd,
                  "py-4 text-center text-(--dais-stage-muted)",
                )}
              >
                No one waiting.
              </li>
            )}
            {upcoming.map((s, i) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-[8px] bg-(--dais-stage-ctl-bg) px-4 py-1"
              >
                <span
                  className={cn(
                    daisType.bodyMd,
                    "flex min-w-0 items-center gap-2 text-(--dais-stage-fg)",
                  )}
                >
                  <span className="font-mono text-[12px] tabular-nums text-(--dais-stage-muted)">
                    {i + 1}.
                  </span>
                  <CountryFlag country={s.country} size="sm" />
                  <span className="truncate">{s.country}</span>
                </span>
                {canRun && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => act(() => removeModSpeaker(s.id))}
                    aria-label={`Remove ${s.country}`}
                    className={cn(
                      daisFocus,
                      "grid size-7 place-items-center rounded-full text-(--dais-stage-muted) hover:text-(--dais-error) disabled:opacity-40",
                    )}
                  >
                    <Close className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>

      {canRun && (
        <SpeakerPicker
          dialogRef={pickerRef}
          title="Add to the moderated caucus"
          description="Delegations marked present on this session’s roll call. Pick several to queue them in that order."
          delegations={eligible}
          unavailable={unavailable}
          multiple
          confirmLabel={(n) => (n > 1 ? `Add ${n} to Mod` : "Add to Mod")}
          pending={adding}
          error={pickerError}
          onConfirm={(ids) => {
            setPickerError(null);
            startAdding(async () => {
              const result = await addModSpeakers(motion.id, ids);
              if (!result.ok) {
                setPickerError(result.message);
                return;
              }
              pickerRef.current?.close();
              onAdded(result.message);
            });
          }}
        />
      )}
    </div>
  );
}

/** Unmoderated caucus / consultation of the whole: one clock for the whole caucus. */
function TotalCaucus({ totalS }: { totalS: number }) {
  const total = useCountdown(totalS, String(totalS));
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <span
        className={cn(
          daisType.labelSm,
          "uppercase tracking-widest text-(--dais-stage-muted)",
        )}
      >
        Total Caucus Time Remaining
      </span>
      <span
        role="timer"
        aria-live="off"
        className={cn(displayXl, "tabular-nums text-(--dais-stage-heading)")}
      >
        {clock(total.remaining)}
      </span>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
        <button
          type="button"
          disabled={total.remaining === 0}
          onClick={total.toggle}
          className={cn(stageSolid, daisType.labelLg, "px-6 py-2")}
        >
          {total.ticking ? (
            <Pause className="size-[18px]" />
          ) : (
            <Play className="size-[18px]" />
          )}
          {total.ticking ? "Pause" : "Start"}
        </button>
        <button
          type="button"
          onClick={total.reset}
          className={cn(stageGhost, daisType.labelLg, "px-6 py-2")}
        >
          <Restart className="size-[18px]" />
          Reset
        </button>
      </div>
    </div>
  );
}
