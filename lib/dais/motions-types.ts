/** Shared (client-safe) motions and caucus types. */

import type { GslDelegation } from "@/lib/dais/gsl-types";
import type { DaisSessionSummary } from "@/lib/dais/roll-call-types";

export type MotionKind = "mod" | "unmod" | "cow" | "other";
export type MotionStatus = "pending" | "passed" | "failed";

export const MOTION_KINDS: MotionKind[] = ["mod", "unmod", "cow", "other"];

export const MOTION_KIND_LABELS: Record<MotionKind, string> = {
  mod: "Moderated Caucus",
  unmod: "Unmoderated Caucus",
  cow: "Consultation of the Whole",
  other: "Substantive / Other",
};

export type Motion = {
  id: string;
  kind: MotionKind;
  proposer: string | null; // country
  proposerId: string | null;
  topic: string;
  totalS: number | null;
  speakerS: number | null;
  status: MotionStatus;
  launchedAt: string | null;
  endedAt: string | null;
  createdAt: string;
};

export type ModSpeaker = {
  id: string;
  portfolioId: string;
  country: string;
  state: "upcoming" | "speaking" | "spoken";
};

export type MotionsData = {
  session: DaisSessionSummary | null;
  motions: Motion[]; // newest first
  live: Motion | null; // the launched caucus still running
  modSpeakers: ModSpeaker[]; // the live mod caucus's queue, in order
  eligible: GslDelegation[];
};

/** Most speakers a moderated caucus can hold. */
export function maxSpeakers(totalS: number | null, speakerS: number | null): number | null {
  if (!totalS || !speakerS) return null;
  return Math.max(1, Math.floor(totalS / speakerS));
}

/** "10m total · 45s/spk (13 max)", "12m total", or "Procedural / Substantive". */
export function motionParams(m: Pick<Motion, "kind" | "totalS" | "speakerS">): string {
  if (m.kind === "other" || !m.totalS) return "Procedural / Substantive";
  const minutes = `${Math.round((m.totalS / 60) * 10) / 10}m total`;
  if (m.kind !== "mod" || !m.speakerS) return minutes;
  return `${minutes} · ${m.speakerS}s/spk (${maxSpeakers(m.totalS, m.speakerS)} max)`;
}
