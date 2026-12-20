"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { ArrowRight } from "@/components/icons/ArrowRight";
import { ChevronDown } from "@/components/icons/ChevronDown";
import { Close } from "@/components/icons/Close";
import { LiveDot } from "@/components/icons/LiveDot";
import { Pause } from "@/components/icons/Pause";
import { Play } from "@/components/icons/Play";
import { Plus } from "@/components/icons/Plus";
import { Restart } from "@/components/icons/Restart";
import {
  addGslSpeakers,
  moveGslSpeaker,
  nextGslSpeaker,
  removeGslSpeaker,
  setGslSpeakingTime,
  yieldGslSpeaker,
} from "@/lib/dais/gsl-actions";
import {
  GSL_MAX_TIME_S,
  GSL_MIN_TIME_S,
  GSL_YIELD_LABELS,
  yieldNote,
  type GslData,
  type GslSpeaker,
  type GslYield,
} from "@/lib/dais/gsl-types";
import {
  ROLL_STATUS_LABELS,
  type DaisActionResult,
} from "@/lib/dais/roll-call-types";
import { cn } from "@/lib/utils";
import { CountryFlag } from "../CountryFlag";
import { daisFocus, daisType } from "../styles";
import { SpeakerPicker } from "./SpeakerPicker";

type Props = {
  committeeName: string;
  data: GslData;
  readOnly: boolean;
};

type Notice = { tone: "ok" | "error"; text: string } | null;
type Tab = "upcoming" | "spoken";

const TIME_STEP_S = 15;

function clock(totalS: number) {
  const m = String(Math.floor(totalS / 60)).padStart(2, "0");
  const s = String(totalS % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/** The timer type from the design: 32px on phones, 88px from md. */
const displayXl =
  "text-[32px]/[38px] tracking-[-0.5px] font-semibold md:text-[88px]/[92px] md:tracking-[-2px]";

const stageGhostButton = cn(
  daisType.labelLg,
  daisFocus,
  "inline-flex items-center gap-1 rounded-full border border-(--dais-stage-rule) bg-(--dais-stage-ctl-bg) px-4 py-2 text-(--dais-stage-fg)",
  "transition-colors duration-150 ease-out hover:bg-(--dais-stage-ctl-hover) disabled:cursor-not-allowed disabled:opacity-50",
);
const stageSolidButton = cn(
  daisType.labelLg,
  daisFocus,
  "inline-flex items-center justify-center gap-1 rounded-full bg-(--dais-stage-btn-bg) px-6 py-2 text-(--dais-stage-btn-fg)",
  "transition-opacity duration-150 ease-out hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
);
const iconButton = cn(
  daisFocus,
  "grid size-8 place-items-center rounded-full text-(--dais-on-surface-variant)",
  "transition-colors duration-150 ease-out hover:bg-(--dais-surface-container) hover:text-(--dais-on-surface) disabled:pointer-events-none disabled:opacity-30",
);

export function GslClient({ committeeName, data, readOnly }: Props) {
  const router = useRouter();
  const { session, current, upcoming, spoken, eligible } = data;
  const canRun = !readOnly && session?.status === "open";

  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<Tab>("upcoming");

  // Speaking time: shown at once, saved in the background.
  const [speakingTimeS, setSpeakingTimeS] = useState(data.speakingTimeS);

  // The speech clock runs on this laptop and restarts for each new speaker.
  const [remaining, setRemaining] = useState(data.speakingTimeS);
  const [running, setRunning] = useState(false);
  const [clockFor, setClockFor] = useState(current?.id ?? null);
  if ((current?.id ?? null) !== clockFor) {
    setClockFor(current?.id ?? null);
    setRemaining(speakingTimeS);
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

  const addDialog = useRef<HTMLDialogElement>(null);
  const yieldDialog = useRef<HTMLDialogElement>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  function act(task: () => Promise<DaisActionResult>, after?: () => void) {
    setNotice(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) {
        setNotice({ tone: "error", text: result.message });
        return;
      }
      if (result.message) setNotice({ tone: "ok", text: result.message });
      after?.();
      router.refresh();
    });
  }

  function changeTime(delta: number) {
    const next = Math.min(
      GSL_MAX_TIME_S,
      Math.max(GSL_MIN_TIME_S, speakingTimeS + delta),
    );
    if (next === speakingTimeS) return;
    setSpeakingTimeS(next);
    if (!running) setRemaining(next);
    act(() => setGslSpeakingTime(next));
  }

  function pickForDialog(
    dialog: HTMLDialogElement | null,
    task: () => Promise<DaisActionResult>,
  ) {
    setDialogError(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) {
        setDialogError(result.message);
        return;
      }
      dialog?.close();
      setNotice({ tone: "ok", text: result.message });
      router.refresh();
    });
  }

  // Who can't be added again, and why (shown in the picker).
  const queued = useMemo(() => {
    const map = new Map<string, string>();
    if (current) map.set(current.portfolioId, "Speaking now");
    upcoming.forEach((s, i) => map.set(s.portfolioId, `In queue · #${i + 1}`));
    return map;
  }, [current, upcoming]);

  const yieldTargets = useMemo(() => {
    const map = new Map<string, string>();
    if (current) map.set(current.portfolioId, "Speaking now");
    return map;
  }, [current]);

  const progress =
    speakingTimeS > 0 ? Math.min(100, (remaining / speakingTimeS) * 100) : 0;
  const badgeText = session
    ? `Session ${session.number} · ${session.status === "open" ? "Active" : "Locked"}`
    : "No session yet";

  return (
    <div className="flex flex-1 flex-col gap-8">
      {/* Header & speaking time */}
      <section
        aria-labelledby="gsl-heading"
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
              {committeeName} · GSL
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
            id="gsl-heading"
            className={cn(daisType.displayLg, "text-(--dais-primary)")}
          >
            General Speakers’ List
          </h1>
        </div>

        <div className="flex items-center gap-2 self-start rounded-full border border-(--dais-outline-variant) bg-(--dais-surface-low) px-4 py-1 md:shrink-0 md:self-auto">
          <span
            className={cn(daisType.labelSm, "text-(--dais-on-surface-variant)")}
          >
            Speaker time
          </span>
          <button
            type="button"
            onClick={() => changeTime(-TIME_STEP_S)}
            disabled={!canRun || speakingTimeS <= GSL_MIN_TIME_S}
            aria-label="Decrease speaking time by 15 seconds"
            className={iconButton}
          >
            <span aria-hidden="true" className="text-[18px] leading-none">
              −
            </span>
          </button>
          <span
            className={cn(
              daisType.titleLg,
              "px-1 tabular-nums text-(--dais-primary)",
            )}
          >
            {clock(speakingTimeS)}
          </span>
          <button
            type="button"
            onClick={() => changeTime(TIME_STEP_S)}
            disabled={!canRun || speakingTimeS >= GSL_MAX_TIME_S}
            aria-label="Increase speaking time by 15 seconds"
            className={iconButton}
          >
            <Plus className="size-[18px]" />
          </button>
        </div>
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
          call, then build the speakers’ list here.
        </p>
      )}

      <section className="grid grid-cols-1 items-stretch gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-12">
        {/* Now speaking */}
        <div className="relative flex flex-col justify-between gap-8 overflow-hidden rounded-[16px] border border-(--dais-stage-border) bg-(--dais-stage-bg) p-8 text-(--dais-stage-fg) lg:col-span-7">
          <div
            aria-hidden="true"
            className="absolute top-0 right-0 h-12 w-16 rounded-bl-[16px] bg-(--dais-surface)"
          />

          <div className="flex flex-col gap-2 pr-12">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  daisType.labelSm,
                  "uppercase tracking-widest text-(--dais-stage-muted)",
                )}
              >
                Now Speaking
              </span>
              {current && (
                <span
                  className={cn(
                    daisType.labelSm,
                    "rounded-full bg-(--dais-stage-chip-bg) px-2 py-1 text-(--dais-stage-chip-fg)",
                  )}
                >
                  {ROLL_STATUS_LABELS[current.status]}
                </span>
              )}
            </div>
            <div className="flex items-center gap-4">
              {current && <CountryFlag country={current.country} size="lg" />}
              <h2
                className={cn(
                  daisType.displayLg,
                  "min-w-0 text-balance text-(--dais-stage-heading)",
                )}
              >
                {current ? current.country : "Floor is open"}
              </h2>
            </div>
            <p className={cn(daisType.bodyMd, "text-(--dais-stage-muted)")}>
              {current
                ? current.yieldTo
                  ? `${yieldNote(current)}.`
                  : "No yield recorded yet for this speech."
                : upcoming.length
                  ? `${upcoming.length} waiting. Call the first speaker to begin.`
                  : "Add delegations to the queue to open the speakers’ list."}
            </p>
          </div>

          {/* Timer + progress */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <span
                role="timer"
                aria-live="off"
                className={cn(
                  displayXl,
                  "tabular-nums text-(--dais-stage-heading)",
                )}
              >
                {clock(remaining)}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!current || remaining === 0}
                  onClick={() => setRunning(!ticking)}
                  className={stageSolidButton}
                >
                  {ticking ? (
                    <Pause className="size-[18px]" />
                  ) : (
                    <Play className="size-[18px]" />
                  )}
                  {ticking
                    ? "Pause"
                    : remaining < speakingTimeS
                      ? "Resume"
                      : "Start"}
                </button>
                <button
                  type="button"
                  disabled={!current}
                  onClick={() => {
                    setRunning(false);
                    setRemaining(speakingTimeS);
                  }}
                  className={stageGhostButton}
                >
                  <Restart className="size-[18px]" />
                  Reset
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-(--dais-stage-ctl-bg)">
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-150 ease-out",
                  remaining === 0 && current
                    ? "bg-(--dais-error)"
                    : "bg-(--dais-stage-heading)",
                )}
                style={{ width: `${current ? progress : 0}%` }}
              />
            </div>
          </div>

          {/* Yield + next speaker */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-(--dais-stage-rule) pt-4">
            <div className="flex flex-wrap items-center gap-1">
              <span
                className={cn(
                  daisType.labelSm,
                  "mr-1 uppercase tracking-wider text-(--dais-stage-muted)",
                )}
              >
                Yield to:
              </span>
              {(Object.keys(GSL_YIELD_LABELS) as GslYield[]).map((y) => (
                <button
                  key={y}
                  type="button"
                  disabled={!canRun || !current || pending}
                  aria-pressed={current?.yieldTo === y}
                  onClick={() => {
                    if (!current) return;
                    if (y === "delegate") {
                      setDialogError(null);
                      yieldDialog.current?.showModal();
                      return;
                    }
                    act(() => yieldGslSpeaker(current.id, y));
                  }}
                  className={cn(
                    daisType.labelSm,
                    daisFocus,
                    "rounded-full border px-4 py-1 transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50",
                    current?.yieldTo === y
                      ? "border-(--dais-stage-btn-bg) bg-(--dais-stage-btn-bg) text-(--dais-stage-btn-fg)"
                      : "border-(--dais-stage-rule) text-(--dais-stage-fg) hover:bg-(--dais-stage-ctl-bg)",
                  )}
                >
                  {GSL_YIELD_LABELS[y]}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={
                !canRun || pending || (!current && upcoming.length === 0)
              }
              onClick={() => session && act(() => nextGslSpeaker(session.id))}
              className={stageSolidButton}
            >
              {current
                ? upcoming.length
                  ? "Next Speaker"
                  : "End speech"
                : "Call first speaker"}
              <ArrowRight className="size-[18px]" />
            </button>
          </div>
        </div>

        {/* Queue */}
        <aside
          aria-labelledby="queue-heading"
          className="flex min-h-0 flex-col gap-6 rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface-low) p-6 md:p-8 lg:col-span-5"
        >
          <div className="flex flex-col gap-2 border-b border-(--dais-outline-variant)/50 pb-4">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="queue-heading"
                className={cn(daisType.headlineMd, "text-(--dais-on-surface)")}
              >
                Speakers Queue
              </h2>
              <span
                className={cn(
                  daisType.labelSm,
                  "text-(--dais-on-surface-variant)",
                )}
              >
                {eligible.length} Present / P&amp;V eligible
              </span>
            </div>
            <button
              type="button"
              disabled={!canRun}
              onClick={() => {
                setDialogError(null);
                addDialog.current?.showModal();
              }}
              className={cn(
                daisType.labelLg,
                daisFocus,
                "flex w-full items-center justify-between gap-2 rounded-full border border-(--dais-outline-variant) bg-(--dais-card) py-2 pr-2 pl-4 text-(--dais-on-surface-variant)",
                "transition-colors duration-150 ease-out hover:border-(--dais-primary) hover:text-(--dais-on-surface) disabled:cursor-not-allowed disabled:opacity-50",
              )}
            >
              Add delegations to the speakers’ list…
              <span className="inline-flex items-center gap-1 rounded-full bg-(--dais-primary) px-4 py-1 text-(--dais-on-primary)">
                <Plus className="size-4" />
                Add
              </span>
            </button>
          </div>

          <div
            role="group"
            aria-label="Queue view"
            className="inline-flex items-center gap-1 self-start rounded-full border border-(--dais-outline-variant) bg-(--dais-card) p-1"
          >
            {(["upcoming", "spoken"] as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  daisType.labelSm,
                  daisFocus,
                  "rounded-full px-4 py-1 transition-colors duration-150 ease-out",
                  tab === t
                    ? "bg-(--dais-primary) text-(--dais-on-primary)"
                    : "text-(--dais-on-surface-variant) hover:text-(--dais-on-surface)",
                )}
              >
                {t === "upcoming"
                  ? `Upcoming (${upcoming.length})`
                  : `Already Spoken (${spoken.length})`}
              </button>
            ))}
          </div>

          {/* Grows with the card; the list scrolls inside it rather than growing the page. */}
          <div className="relative lg:min-h-[300px] lg:flex-1">
            <ol className="-mr-2 flex flex-col gap-2 overflow-y-auto pr-2 lg:absolute lg:inset-0">
              {tab === "upcoming" ? (
                upcoming.length === 0 ? (
                  <EmptyRow text="No upcoming speakers. Add a present delegation above." />
                ) : (
                  upcoming.map((s, i) => (
                    <QueueRow key={s.id} speaker={s} index={i}>
                      {canRun && (
                        <>
                          <button
                            type="button"
                            disabled={i === 0 || pending}
                            onClick={() => act(() => moveGslSpeaker(s.id, -1))}
                            aria-label={`Move ${s.country} up`}
                            className={iconButton}
                          >
                            <ChevronDown className="size-[18px] rotate-180" />
                          </button>
                          <button
                            type="button"
                            disabled={i === upcoming.length - 1 || pending}
                            onClick={() => act(() => moveGslSpeaker(s.id, 1))}
                            aria-label={`Move ${s.country} down`}
                            className={iconButton}
                          >
                            <ChevronDown className="size-[18px]" />
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => act(() => removeGslSpeaker(s.id))}
                            aria-label={`Remove ${s.country}`}
                            className={cn(
                              iconButton,
                              "hover:text-(--dais-error)",
                            )}
                          >
                            <Close className="size-[18px]" />
                          </button>
                        </>
                      )}
                    </QueueRow>
                  ))
                )
              ) : spoken.length === 0 ? (
                <EmptyRow text="Nobody has spoken yet this session." />
              ) : (
                spoken.map((s) => (
                  <QueueRow key={s.id} speaker={s} note={yieldNote(s)} muted>
                    <span className="font-mono text-[12px]/[18px] text-(--dais-on-surface-variant)">
                      Spoken
                    </span>
                  </QueueRow>
                ))
              )}
            </ol>
          </div>
        </aside>
      </section>

      {canRun && session && (
        <>
          <SpeakerPicker
            dialogRef={addDialog}
            title="Add to the speakers’ list"
            description="Delegations marked present on this session’s roll call. Pick several to queue them in that order."
            delegations={eligible}
            unavailable={queued}
            multiple
            confirmLabel={(n) => (n > 1 ? `Add ${n} to queue` : "Add to queue")}
            pending={pending}
            error={dialogError}
            onConfirm={(ids) =>
              pickForDialog(addDialog.current, () =>
                addGslSpeakers(session.id, ids),
              )
            }
          />
          <SpeakerPicker
            dialogRef={yieldDialog}
            title={
              current ? `${current.country} yields to…` : "Yield to a delegate"
            }
            description="The remaining time goes to the delegation you pick."
            delegations={eligible}
            unavailable={yieldTargets}
            multiple={false}
            confirmLabel={() => "Confirm yield"}
            pending={pending}
            error={dialogError}
            onConfirm={([id]) =>
              current &&
              pickForDialog(yieldDialog.current, () =>
                yieldGslSpeaker(current.id, "delegate", id),
              )
            }
          />
        </>
      )}
    </div>
  );
}

function QueueRow({
  speaker,
  index,
  note,
  muted,
  children,
}: {
  speaker: GslSpeaker;
  index?: number;
  note?: string;
  muted?: boolean;
  children?: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-center justify-between gap-2 rounded-[16px] border px-4 py-2",
        muted
          ? "border-(--dais-outline-variant)/60 bg-(--dais-card)/60"
          : "border-(--dais-outline-variant) bg-(--dais-card)",
      )}
    >
      <div className="flex min-w-0 items-center gap-4">
        {index !== undefined && (
          <span className="font-mono text-[12px]/[18px] tabular-nums text-(--dais-on-surface-variant)">
            {String(index + 1).padStart(2, "0")}
          </span>
        )}
        <CountryFlag country={speaker.country} />
        <div className="flex min-w-0 flex-col">
          <span
            className={cn(
              daisType.bodyMd,
              "truncate font-medium text-(--dais-on-surface)",
            )}
          >
            {speaker.country}
          </span>
          <span
            className={cn(daisType.labelSm, "text-(--dais-on-surface-variant)")}
          >
            {note ?? ROLL_STATUS_LABELS[speaker.status]}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </li>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <li
      className={cn(
        daisType.bodyMd,
        "py-6 text-center text-(--dais-on-surface-variant)",
      )}
    >
      {text}
    </li>
  );
}
