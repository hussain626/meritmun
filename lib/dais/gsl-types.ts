/** Shared (client-safe) General Speakers' List types. */

import type { DaisSessionSummary, RollStatus } from "@/lib/dais/roll-call-types";

export type GslYield = "chair" | "delegate" | "questions";

export const GSL_YIELD_LABELS: Record<GslYield, string> = {
  chair: "Chair",
  delegate: "Delegate",
  questions: "Questions",
};

/** A delegation that may speak: marked present on the session's roll call. */
export type GslDelegation = {
  portfolioId: string;
  country: string;
  status: Exclude<RollStatus, "absent">;
};

export type GslSpeaker = {
  id: string;
  portfolioId: string;
  country: string;
  /** Their roll-call status this session. */
  status: RollStatus;
  yieldTo: GslYield | null;
  yieldCountry: string | null;
  startedAt: string | null;
  finishedAt: string | null;
};

export type GslData = {
  session: DaisSessionSummary | null;
  speakingTimeS: number;
  current: GslSpeaker | null;
  upcoming: GslSpeaker[]; // in queue order
  spoken: GslSpeaker[]; // most recent first
  eligible: GslDelegation[]; // alphabetical
};

export const GSL_MIN_TIME_S = 15;
export const GSL_MAX_TIME_S = 600;
export const GSL_DEFAULT_TIME_S = 90;

/** "Yielded to the Chair", or "Completed speech" with no yield recorded. */
export function yieldNote(s: Pick<GslSpeaker, "yieldTo" | "yieldCountry">): string {
  if (s.yieldTo === "chair") return "Yielded to the Chair";
  if (s.yieldTo === "questions") return "Yielded to questions";
  if (s.yieldTo === "delegate") return `Yielded to ${s.yieldCountry ?? "a delegate"}`;
  return "Completed speech";
}
