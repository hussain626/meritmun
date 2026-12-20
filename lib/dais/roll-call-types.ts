/** Shared (client-safe) roll-call types. */

export type RollStatus = "absent" | "present" | "present_voting";

export const ROLL_STATUSES: RollStatus[] = ["present", "present_voting", "absent"];

export const ROLL_STATUS_LABELS: Record<RollStatus, string> = {
  present: "Present",
  present_voting: "Present & Voting",
  absent: "Absent",
};

export type RollRow = {
  portfolioId: string;
  country: string;
  delegateNames: string[];
  isObserver: boolean;
  addedByDais: boolean;
  status: RollStatus;
  arrivedLateAt: string | null;
};

export type DaisSessionSummary = {
  id: string;
  number: number;
  label: string | null;
  status: "open" | "closed";
  rollCallSavedAt: string | null;
  openedAt: string;
};

export type RollCallData = {
  sessions: DaisSessionSummary[]; // newest first
  session: DaisSessionSummary | null; // the one shown
  rows: RollRow[];
};

export type DaisActionResult = { ok: true; message: string } | { ok: false; message: string };

/** Counts and thresholds for a roll call (majorities against those present). */
export function rollCallTotals(rows: Pick<RollRow, "status" | "isObserver">[]) {
  let present = 0;
  let presentVoting = 0;
  let absent = 0;
  for (const row of rows) {
    if (row.isObserver) continue;
    if (row.status === "present") present += 1;
    else if (row.status === "present_voting") presentVoting += 1;
    else absent += 1;
  }
  const pool = present + presentVoting;
  return {
    total: present + presentVoting + absent,
    present,
    presentVoting,
    absent,
    simple: pool > 0 ? Math.floor(pool / 2) + 1 : 0,
    twoThirds: pool > 0 ? Math.ceil((pool * 2) / 3) : 0,
  };
}
