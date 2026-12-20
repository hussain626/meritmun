/** Shared (client-safe) crisis console types. */

export type CrisisSeverity = "critical" | "high" | "elevated";

export const CRISIS_SEVERITIES: CrisisSeverity[] = ["critical", "high", "elevated"];

export const CRISIS_SEVERITY_LABELS: Record<CrisisSeverity, string> = {
  critical: "CRITICAL — Immediate Floor Halt",
  high: "HIGH — Urgent Directive",
  elevated: "ELEVATED — Intelligence Brief",
};

export type CrisisUpdate = {
  id: string;
  title: string;
  severity: CrisisSeverity;
  body: string;
  createdAt: string;
  broadcastAt: string | null;
  broadcastCount: number;
};

/** HH:MM in conference time, the same on the server and in the browser. */
export function crisisTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Karachi",
  });
}
