import "server-only";
import type { DaisCommittee } from "@/lib/dais/committee";
import { getMotions } from "@/lib/dais/motions";
import { MOTION_KIND_LABELS } from "@/lib/dais/motions-types";
import type { Attendance } from "@/lib/dais/procedure";
import { getRollCall } from "@/lib/dais/roll-call";
import { createClient } from "@/lib/supabase/server";

/** Data for the dais dashboard (`/dais`), for the committee being run. */

export type LiveCaucus = {
  kind: string; // "Moderated Caucus", "Unmoderated Caucus", "GSL" …
  topic: string;
  totalTimeS: number;
  speakingTimeS: number | null;
  proposedBy: string;
  remainingS: number;
  running: boolean;
};

export type DaisDashboard = {
  conferenceLabel: string;
  committee: {
    name: string;
    shortName: string;
    agenda: string;
    format: string; // "Double Delegation"
    dates: string;
    seatNote: string;
  };
  session: { number: number; open: boolean } | null;
  /** Set when the dais tables cannot be read (e.g. the SQL has not been run). */
  setupError: string | null;
  attendance: Attendance;
  live: LiveCaucus | null;
};

const CONFERENCE_LABEL = "MERITMUN III";
const CONFERENCE_DATES = "1–3 January 2027";
const DEFAULT_QUORUM = 0.3333;

const SEAT_NOTES: Record<string, string> = {
  "general-assembly": "General Assembly seats",
  specialised: "Specialised seats",
  crisis: "Crisis seats",
  press: "Press seats",
};

/** The caucus launched on the Motions page and not yet ended, if any. */
async function liveCaucus(committee: DaisCommittee): Promise<LiveCaucus | null> {
  try {
    const { live } = await getMotions(committee);
    if (!live || !live.totalS) return null;
    return {
      kind: MOTION_KIND_LABELS[live.kind],
      topic: live.topic,
      totalTimeS: live.totalS,
      speakingTimeS: live.speakerS,
      proposedBy: live.proposer ?? "the floor",
      // Caucus clocks run on the Motions page; the dashboard shows the full length.
      remainingS: live.totalS,
      running: false,
    };
  } catch {
    return null; // motions not set up yet
  }
}

async function quorumFraction(committee: DaisCommittee): Promise<number> {
  if (committee.demo) return DEFAULT_QUORUM;
  const client = await createClient();
  const { data } = await client
    .from("committee_rules")
    .select("quorum_fraction")
    .eq("committee_id", committee.id)
    .maybeSingle();
  const value = Number(data?.quorum_fraction);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_QUORUM;
}

export async function getDaisDashboard(committee: DaisCommittee): Promise<DaisDashboard> {
  let setupError: string | null = null;
  const [rollCall, quorum, live] = await Promise.all([
    getRollCall(committee).catch((error: unknown) => {
      setupError = error instanceof Error ? error.message : "The roll call could not be loaded.";
      return { sessions: [], session: null, rows: [] };
    }),
    quorumFraction(committee),
    liveCaucus(committee),
  ]);

  const members = rollCall.rows.filter((r) => !r.isObserver);
  const open = rollCall.session?.status === "open" ? rollCall.session : null;
  const present = open ? members.filter((r) => r.status !== "absent").length : 0;
  const presentVoting = open ? members.filter((r) => r.status === "present_voting").length : 0;

  return {
    conferenceLabel: CONFERENCE_LABEL,
    committee: {
      name: committee.name,
      shortName: committee.abbr,
      agenda: committee.agenda,
      format: committee.isDoubleDelegate ? "Double Delegation" : "Single Delegation",
      dates: CONFERENCE_DATES,
      seatNote: SEAT_NOTES[committee.type] ?? "Committee seats",
    },
    session: rollCall.session
      ? { number: rollCall.session.number, open: rollCall.session.status === "open" }
      : null,
    setupError,
    attendance: {
      members: members.length,
      present,
      presentVoting,
      quorumFraction: quorum,
    },
    live,
  };
}
