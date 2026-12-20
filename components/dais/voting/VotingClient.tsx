"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { CheckCircle } from "@/components/icons/CheckCircle";
import { LiveDot } from "@/components/icons/LiveDot";
import { Minus } from "@/components/icons/Minus";
import { Plus } from "@/components/icons/Plus";
import { crisisTime as clockTime } from "@/lib/dais/crisis-types";
import { cn } from "@/lib/utils";
import { finalizeVote } from "@/lib/dais/voting-actions";
import {
  BALLOT_CHOICES,
  BALLOT_LABELS,
  MAJORITY_LABELS,
  METHOD_LABELS,
  ROUND_TWO_CHOICES,
  SUBJECT_MAX,
  checkPlacard,
  checkRollCall,
  finalChoice,
  rollCallCounts,
  toBallots,
  voteResult,
  type BallotChoice,
  type RollVote,
  type SavedVote,
  type VoteMajority,
  type VoteMethod,
  type VotingData,
} from "@/lib/dais/voting-types";
import { CountryFlag } from "../CountryFlag";
import { daisFocus, daisType } from "../styles";

type Props = {
  committeeName: string;
  data: VotingData;
  readOnly: boolean;
};

type Notice = { tone: "ok" | "error"; text: string } | null;
type Counts = { yes: number; no: number; abstain: number };

const ZERO: Counts = { yes: 0, no: 0, abstain: 0 };

function segment(active: boolean) {
  return cn(
    daisFocus,
    "rounded-full transition-colors duration-150 ease-out disabled:cursor-not-allowed",
    active
      ? "bg-(--dais-primary) text-(--dais-on-primary)"
      : "text-(--dais-on-surface-variant) hover:text-(--dais-on-surface) disabled:hover:text-(--dais-on-surface-variant)",
  );
}

export function VotingClient({ committeeName, data, readOnly }: Props) {
  const router = useRouter();
  const { session, voters, votes } = data;
  const canRun = !readOnly && session?.status === "open";

  const [method, setMethod] = useState<VoteMethod>("placard");
  const [majority, setMajority] = useState<VoteMajority>("simple");
  const [subject, setSubject] = useState("");
  const [placard, setPlacard] = useState<Counts>(ZERO);
  const [rollVotes, setRollVotes] = useState<Map<string, RollVote>>(
    () => new Map(),
  );
  const [roundTwo, setRoundTwo] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();

  const roll = useMemo(
    () => rollCallCounts(voters, rollVotes),
    [voters, rollVotes],
  );
  const counts: Counts = method === "placard" ? placard : roll;
  const result = voteResult(majority, counts.yes, counts.no);
  const presentOnly = voters.filter((v) => v.status === "present").length;
  const guide = voteResult(majority, voters.length, 0).needed; // if everyone votes

  function setCount(key: keyof Counts, value: number) {
    setPlacard((c) => ({
      ...c,
      [key]: Math.max(0, Math.min(99, Math.round(value) || 0)),
    }));
    setNotice(null);
  }

  function cast(portfolioId: string, choice: BallotChoice) {
    setRollVotes((prev) => {
      const next = new Map(prev);
      const v = next.get(portfolioId) ?? { first: null, second: null };
      if (roundTwo) {
        next.set(portfolioId, {
          ...v,
          second: v.second === choice ? null : choice,
        });
      } else if (v.first === choice) {
        next.delete(portfolioId);
      } else {
        next.set(portfolioId, {
          first: choice,
          second: choice === "pass" ? v.second : null,
        });
      }
      return next;
    });
    setNotice(null);
  }

  function finalize() {
    if (!session) return;
    const title = subject.trim();
    if (!title) {
      setNotice({
        tone: "error",
        text: "Name what is being voted on first, for example Draft Resolution 1.1.",
      });
      return;
    }
    const problem =
      method === "placard"
        ? checkPlacard(voters, placard.yes, placard.no, placard.abstain)
        : checkRollCall(voters, rollVotes);
    if (problem) {
      setNotice({ tone: "error", text: problem });
      return;
    }
    const saved = { ...counts };
    const outcome = result.passed ? "PASSES" : "FAILS";
    startTransition(async () => {
      const res = await finalizeVote({
        sessionId: session.id,
        subject: title,
        method,
        majority,
        yes: placard.yes,
        no: placard.no,
        abstain: placard.abstain,
        ballots: toBallots(rollVotes),
      });
      if (!res.ok) {
        setNotice({ tone: "error", text: res.message });
        return;
      }
      setNotice({
        tone: "ok",
        text: `Vote saved: ${title} ${outcome} (${saved.yes}–${saved.no}–${saved.abstain}).`,
      });
      setSubject("");
      setPlacard(ZERO);
      setRollVotes(new Map());
      setRoundTwo(false);
      router.refresh();
    });
  }

  const badgeText = session
    ? `Session ${session.number} · ${voters.length} Present`
    : "No session yet";
  const listed = roundTwo
    ? voters.filter((v) => rollVotes.get(v.portfolioId)?.first === "pass")
    : voters;
  const passCount = Array.from(rollVotes.values()).filter(
    (v) => v.first === "pass",
  ).length;
  const progress = voters.length
    ? Math.min(100, Math.round((counts.yes / voters.length) * 100))
    : 0;

  const finalizeButton = (
    <button
      type="button"
      onClick={finalize}
      disabled={!canRun || pending}
      className={cn(
        daisType.labelLg,
        daisFocus,
        "inline-flex items-center justify-center gap-1 rounded-full bg-(--dais-primary) px-8 py-2 text-(--dais-on-primary)",
        "transition-opacity duration-150 ease-out hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
      )}
    >
      <CheckCircle className="size-[18px]" />
      {pending ? "Saving…" : "Finalize & Save Vote"}
    </button>
  );

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Header and vote setup */}
      <section
        aria-labelledby="voting-heading"
        className="flex flex-col gap-6 border-b border-(--dais-outline-variant)/50 pb-6"
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  daisType.labelSm,
                  "uppercase tracking-widest text-(--dais-on-surface-variant)",
                )}
              >
                {committeeName} · Voting Procedure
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
              id="voting-heading"
              className={cn(daisType.displayLg, "text-(--dais-primary)")}
            >
              Committee Voting
            </h1>
          </div>

          <div
            role="group"
            aria-label="Voting method"
            className="inline-flex items-center self-start rounded-full border border-(--dais-outline-variant) bg-(--dais-surface-low) p-1 md:self-auto"
          >
            {(["placard", "roll_call"] as VoteMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={method === m}
                onClick={() => {
                  setMethod(m);
                  setNotice(null);
                }}
                className={cn(
                  segment(method === m),
                  daisType.labelLg,
                  "px-4 py-1",
                )}
              >
                {METHOD_LABELS[m]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 items-end gap-4 rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface-low) p-4 lg:grid-cols-12">
          <label className="flex flex-col gap-1 lg:col-span-7">
            <span
              className={cn(
                daisType.labelSm,
                "uppercase tracking-wider text-(--dais-on-surface-variant)",
              )}
            >
              Vote Subject / Resolution Title
            </span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={SUBJECT_MAX}
              placeholder="e.g., Draft Resolution 1.1"
              className={cn(
                daisType.bodyMd,
                "w-full rounded-full border border-(--dais-outline-variant) bg-(--dais-card) px-4 py-2 text-(--dais-on-surface)",
                "placeholder:text-(--dais-on-surface-variant)/60 focus:border-(--dais-primary) focus:ring-1 focus:ring-(--dais-primary) focus:outline-none",
              )}
            />
          </label>

          <div className="flex flex-col gap-1 lg:col-span-5">
            <span
              className={cn(
                daisType.labelSm,
                "uppercase tracking-wider text-(--dais-on-surface-variant)",
              )}
            >
              Majority Threshold ({voters.length} Present · Abstentions
              Excluded)
            </span>
            <div
              role="group"
              aria-label="Majority type"
              className="grid grid-cols-2 gap-1 rounded-full border border-(--dais-outline-variant) bg-(--dais-card) p-1"
            >
              {(["simple", "two_thirds"] as VoteMajority[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={majority === m}
                  onClick={() => setMajority(m)}
                  className={cn(
                    segment(majority === m),
                    daisType.labelSm,
                    "px-2 py-1",
                  )}
                >
                  {MAJORITY_LABELS[m]}
                  {voters.length > 0 &&
                    ` (${voteResult(m, voters.length, 0).needed})`}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Live tally */}
      <section
        aria-label="Live vote tally and result"
        className="flex flex-col gap-4 rounded-[16px] border border-(--dais-stage-border) bg-(--dais-stage-bg) p-6 text-(--dais-stage-fg) md:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <dl className="grid flex-1 grid-cols-2 gap-6 sm:grid-cols-4">
            {[
              {
                label: "In Favor",
                value: counts.yes,
                tone: "text-(--dais-stage-heading)",
              },
              {
                label: "Against",
                value: counts.no,
                tone: "text-(--dais-stage-fg)",
              },
              {
                label: "Abstain",
                value: counts.abstain,
                tone: "text-(--dais-stage-muted)",
              },
              {
                label: "Votes Needed",
                value: result.base > 0 ? result.needed : guide || "—",
                tone: "text-(--dais-stage-heading)",
              },
            ].map((t) => (
              <div key={t.label} className="flex flex-col gap-1">
                <dt
                  className={cn(
                    daisType.labelSm,
                    "uppercase tracking-wider text-(--dais-stage-muted)",
                  )}
                >
                  {t.label}
                </dt>
                <dd className={cn(daisType.displayLg, "tabular-nums", t.tone)}>
                  {t.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
            <span
              className={cn(
                daisType.labelSm,
                "uppercase tracking-wider text-(--dais-stage-muted)",
              )}
            >
              Projected Outcome
            </span>
            <span
              aria-live="polite"
              className={cn(
                daisType.labelLg,
                "rounded-full px-6 py-1",
                result.base === 0
                  ? "border border-(--dais-stage-rule) text-(--dais-stage-muted)"
                  : result.passed
                    ? "bg-(--dais-stage-btn-bg) text-(--dais-stage-btn-fg)"
                    : "bg-(--dais-error-container) text-(--dais-on-error-container)",
              )}
            >
              {result.base === 0
                ? "AWAITING VOTES"
                : result.passed
                  ? "PASSES"
                  : "FAILS"}
            </span>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-(--dais-stage-ctl-bg)">
          <div
            className="h-full rounded-full bg-(--dais-stage-heading) transition-[width] duration-150 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </section>

      {notice && (
        <p
          role="status"
          className={cn(
            daisType.bodyMd,
            "rounded-[12px] border px-4 py-2",
            notice.tone === "error"
              ? "border-(--dais-error) bg-(--dais-error-container)/40 text-(--dais-on-error-container)"
              : "border-(--dais-outline-variant) bg-(--dais-secondary-container) text-(--dais-primary)",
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
          call, then vote here.
        </p>
      )}

      {method === "placard" ? (
        <section aria-label="Placard counters" className="flex flex-col gap-6">
          <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-3">
            {(
              [
                {
                  key: "yes",
                  label: "In Favor",
                  tone: "text-(--dais-primary)",
                },
                {
                  key: "no",
                  label: "Against",
                  tone: "text-(--dais-on-surface)",
                },
                {
                  key: "abstain",
                  label: "Abstain",
                  tone: "text-(--dais-on-surface-variant)",
                },
              ] as const
            ).map((c) => {
              const locked =
                !canRun || (c.key === "abstain" && presentOnly === 0);
              return (
                <div
                  key={c.key}
                  className="flex flex-col justify-between gap-4 rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface-low) p-6"
                >
                  <span
                    className={cn(
                      daisType.labelLg,
                      "flex items-baseline justify-between gap-2 text-(--dais-on-surface)",
                    )}
                  >
                    {c.label}
                    {c.key === "abstain" && (
                      <span
                        className={cn(
                          daisType.labelSm,
                          "text-(--dais-on-surface-variant)",
                        )}
                      >
                        {presentOnly === 0
                          ? "All are Present & Voting"
                          : `Up to ${presentOnly}`}
                      </span>
                    )}
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <StepButton
                      label={`Decrease ${c.label}`}
                      disabled={locked || placard[c.key] === 0}
                      onClick={() => setCount(c.key, placard[c.key] - 1)}
                    >
                      <Minus className="size-[18px]" />
                    </StepButton>
                    <input
                      type="number"
                      min={0}
                      max={voters.length}
                      inputMode="numeric"
                      value={placard[c.key]}
                      disabled={locked}
                      onChange={(e) => setCount(c.key, Number(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      aria-label={`${c.label} count`}
                      className={cn(
                        daisType.headlineLg,
                        c.tone,
                        "w-24 rounded-[8px] border border-(--dais-outline-variant)/60 bg-transparent py-1 text-center tabular-nums",
                        "focus:border-(--dais-primary) focus:ring-1 focus:ring-(--dais-primary) focus:outline-none disabled:opacity-50",
                      )}
                    />
                    <StepButton
                      label={`Increase ${c.label}`}
                      disabled={locked}
                      onClick={() => setCount(c.key, placard[c.key] + 1)}
                    >
                      <Plus className="size-[18px]" />
                    </StepButton>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span
              className={cn(
                daisType.labelSm,
                "text-(--dais-on-surface-variant)",
              )}
            >
              {counts.yes + counts.no + counts.abstain} of {voters.length}{" "}
              delegations counted
            </span>
            {finalizeButton}
          </div>
        </section>
      ) : (
        <section aria-label="Roll call voting" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={roundTwo}
                onClick={() => setRoundTwo((r) => !r)}
                disabled={!roundTwo && passCount === 0}
                className={cn(
                  daisType.labelSm,
                  daisFocus,
                  "rounded-full px-4 py-1 transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50",
                  roundTwo
                    ? "bg-(--dais-primary) text-(--dais-on-primary)"
                    : "border border-(--dais-outline-variant) bg-(--dais-surface-low) text-(--dais-on-surface) hover:bg-(--dais-surface-container)",
                )}
              >
                {roundTwo ? "Back to Round 1" : `Round 2 (${passCount} Passed)`}
              </button>
              <span
                className={cn(
                  daisType.labelSm,
                  "text-(--dais-on-surface-variant)",
                )}
              >
                {roundTwo
                  ? "Round 2: those who passed vote yes or no."
                  : `${voters.length - roll.missing - roll.passed} of ${voters.length} voted · Abstain disabled for Present & Voting delegates`}
              </span>
            </div>
            {finalizeButton}
          </div>

          <div className="divide-y divide-(--dais-outline-variant)/40 overflow-hidden rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface-low)">
            {listed.length === 0 && (
              <p
                className={cn(
                  daisType.bodyMd,
                  "px-6 py-8 text-center text-(--dais-on-surface-variant)",
                )}
              >
                {roundTwo
                  ? "No delegations currently marked Pass."
                  : "No delegation is marked present on the roll call."}
              </p>
            )}
            {listed.map((voter) => {
              const v = rollVotes.get(voter.portfolioId);
              const shown = roundTwo ? (v?.second ?? null) : (v?.first ?? null);
              const final = finalChoice(v);
              return (
                <div
                  key={voter.portfolioId}
                  className="flex flex-col justify-between gap-2 px-6 py-3 transition-colors duration-150 hover:bg-(--dais-row-hover) lg:flex-row lg:items-center"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <CountryFlag country={voter.country} />
                    <span className="truncate text-[16px]/[24px] font-medium text-(--dais-on-surface)">
                      {voter.country}
                    </span>
                    <span
                      className={cn(
                        daisType.labelSm,
                        "shrink-0 rounded-full bg-(--dais-surface-container) px-2 py-1 text-(--dais-on-surface-variant)",
                      )}
                    >
                      {voter.status === "present_voting"
                        ? "Present & Voting"
                        : "Present"}
                    </span>
                    {!roundTwo && v?.first === "pass" && v.second && (
                      <span
                        className={cn(
                          daisType.labelSm,
                          "shrink-0 text-(--dais-on-surface-variant)",
                        )}
                      >
                        Round 2: {BALLOT_LABELS[v.second]}
                      </span>
                    )}
                  </div>
                  <div
                    role="group"
                    aria-label={`${voter.country} vote`}
                    className="flex flex-wrap items-center gap-1"
                  >
                    {BALLOT_CHOICES.map((choice) => {
                      const disabled =
                        !canRun ||
                        (choice === "abstain" &&
                          voter.status === "present_voting") ||
                        (roundTwo && !ROUND_TWO_CHOICES.includes(choice));
                      const active = shown === choice;
                      return (
                        <button
                          key={choice}
                          type="button"
                          aria-pressed={active}
                          disabled={disabled}
                          onClick={() => cast(voter.portfolioId, choice)}
                          className={cn(
                            daisType.labelSm,
                            daisFocus,
                            "rounded-full px-4 py-1 transition-colors duration-150 ease-out",
                            disabled && !active
                              ? "cursor-not-allowed border border-(--dais-outline-variant)/40 text-(--dais-on-surface-variant)/40"
                              : active
                                ? choice.startsWith("no")
                                  ? "bg-(--dais-error-container) text-(--dais-on-error-container)"
                                  : "bg-(--dais-primary) text-(--dais-on-primary)"
                                : "border border-(--dais-outline-variant) text-(--dais-on-surface-variant) hover:text-(--dais-on-surface)",
                          )}
                        >
                          {BALLOT_LABELS[choice]}
                        </button>
                      );
                    })}
                    <span className="sr-only">
                      {final
                        ? `Counted as ${BALLOT_LABELS[final]}`
                        : "No vote yet"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <VoteHistory sessionNumber={session?.number ?? null} votes={votes} />
    </div>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        daisFocus,
        "grid size-11 shrink-0 place-items-center rounded-full border border-(--dais-outline-variant) bg-(--dais-card) text-(--dais-on-surface)",
        "transition-colors duration-150 ease-out hover:bg-(--dais-surface-container) disabled:cursor-not-allowed disabled:opacity-40",
      )}
    >
      {children}
    </button>
  );
}

function VoteHistory({
  sessionNumber,
  votes,
}: {
  sessionNumber: number | null;
  votes: SavedVote[];
}) {
  return (
    <details className="group rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface-low) p-6">
      <summary
        className={cn(
          daisType.titleLg,
          daisFocus,
          "flex cursor-pointer items-center justify-between gap-2 rounded-[8px] text-(--dais-on-surface)",
        )}
      >
        <span>
          {sessionNumber
            ? `Session ${sessionNumber} Vote History`
            : "Vote History"}
        </span>
        <span className="font-mono text-[12px]/[18px] text-(--dais-on-surface-variant)">
          {votes.length} Saved
        </span>
      </summary>
      <div className="mt-4 flex flex-col gap-2 border-t border-(--dais-outline-variant)/50 pt-4">
        {votes.length === 0 && (
          <p
            className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}
          >
            No votes saved in this session yet.
          </p>
        )}
        {votes.map((v) => (
          <div
            key={v.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-(--dais-outline-variant)/60 bg-(--dais-card) px-4 py-2"
          >
            <div className="flex min-w-0 flex-col">
              <span
                className={cn(
                  daisType.labelLg,
                  "truncate text-(--dais-on-surface)",
                )}
              >
                {v.subject}
              </span>
              <span
                className={cn(
                  daisType.labelSm,
                  "text-(--dais-on-surface-variant)",
                )}
              >
                {METHOD_LABELS[v.method]} · {MAJORITY_LABELS[v.majority]} ·{" "}
                {v.yes}–{v.no}–{v.abstain} · {clockTime(v.recordedAt)}
              </span>
            </div>
            <span
              className={cn(
                daisType.labelSm,
                "rounded-full px-4 py-1",
                v.passed
                  ? "bg-(--dais-secondary-container) text-(--dais-on-secondary-container)"
                  : "bg-(--dais-error-container) text-(--dais-on-error-container)",
              )}
            >
              {v.passed ? "PASSES" : "FAILS"}
            </span>
          </div>
        ))}
      </div>
    </details>
  );
}
