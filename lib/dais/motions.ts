import "server-only";
import type { DaisCommittee } from "@/lib/dais/committee";
import { demoMotions, type DemoModSpeaker, type DemoMotion } from "@/lib/dais/demo-store";
import type { GslDelegation } from "@/lib/dais/gsl-types";
import type {
  ModSpeaker,
  Motion,
  MotionKind,
  MotionStatus,
  MotionsData,
} from "@/lib/dais/motions-types";
import { getRollCall } from "@/lib/dais/roll-call";
import type { RollCallData } from "@/lib/dais/roll-call-types";
import { createClient } from "@/lib/supabase/server";

type MotionRow = {
  id: string;
  kind: MotionKind;
  proposer_portfolio_id: string | null;
  topic: string;
  total_s: number | null;
  speaker_s: number | null;
  status: MotionStatus;
  launched_at: string | null;
  ended_at: string | null;
  created_at: string;
};

type SpeakerRow = {
  id: string;
  portfolio_id: string;
  position: number;
  state: ModSpeaker["state"];
};

function assemble(
  roll: RollCallData,
  motions: DemoMotion[],
  speakers: Array<Pick<DemoModSpeaker, "id" | "portfolioId" | "position" | "state">>,
  countryOf: Map<string, string>,
): MotionsData {
  for (const r of roll.rows) countryOf.set(r.portfolioId, r.country);
  const name = (id: string | null) => (id ? countryOf.get(id) ?? "Unknown delegation" : null);

  const list: Motion[] = motions
    .map((m) => ({
      id: m.id,
      kind: m.kind,
      proposer: name(m.proposerId),
      proposerId: m.proposerId,
      topic: m.topic,
      totalS: m.totalS,
      speakerS: m.speakerS,
      status: m.status,
      launchedAt: m.launchedAt,
      endedAt: m.endedAt,
      createdAt: m.createdAt,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const eligible: GslDelegation[] = roll.rows
    .filter((r) => r.status !== "absent")
    .map((r) => ({
      portfolioId: r.portfolioId,
      country: r.country,
      status: r.status as GslDelegation["status"],
    }));

  return {
    session: roll.session,
    motions: list,
    live: list.find((m) => m.launchedAt && !m.endedAt) ?? null,
    modSpeakers: [...speakers]
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        id: s.id,
        portfolioId: s.portfolioId,
        country: name(s.portfolioId) ?? "Unknown delegation",
        state: s.state,
      })),
    eligible,
  };
}

/** The motions of the committee's open session (else its latest) and the live caucus. */
export async function getMotions(committee: DaisCommittee): Promise<MotionsData> {
  const roll = await getRollCall(committee);
  const sessionId = roll.session?.id;

  if (committee.demo) {
    const { motions, modSpeakers } = demoMotions();
    const mine = motions.filter((m) => m.sessionId === sessionId);
    const live = mine.find((m) => m.launchedAt && !m.endedAt);
    return assemble(
      roll,
      mine,
      live ? modSpeakers.filter((s) => s.motionId === live.id) : [],
      new Map(),
    );
  }

  if (!sessionId) return assemble(roll, [], [], new Map());

  const client = await createClient();
  const { data, error } = await client
    .from("dais_motions")
    .select(
      "id, kind, proposer_portfolio_id, topic, total_s, speaker_s, status, launched_at, ended_at, created_at",
    )
    .eq("session_id", sessionId);
  if (error) {
    console.warn("[meritmun/dais] motions", error);
    throw new Error(
      "The motions could not be loaded. Check that supabase/meritmungavel.sql has been run, then refresh.",
    );
  }

  const motions: DemoMotion[] = ((data ?? []) as MotionRow[]).map((r) => ({
    id: r.id,
    sessionId,
    kind: r.kind,
    proposerId: r.proposer_portfolio_id,
    topic: r.topic,
    totalS: r.total_s,
    speakerS: r.speaker_s,
    status: r.status,
    launchedAt: r.launched_at,
    endedAt: r.ended_at,
    createdAt: r.created_at,
  }));

  const live = motions.find((m) => m.launchedAt && !m.endedAt);
  let speakers: SpeakerRow[] = [];
  if (live?.kind === "mod") {
    const { data: rows } = await client
      .from("mod_caucus_speakers")
      .select("id, portfolio_id, position, state")
      .eq("motion_id", live.id);
    speakers = (rows ?? []) as SpeakerRow[];
  }

  // Proposers or speakers no longer on the floor still need a name.
  const known = new Set(roll.rows.map((r) => r.portfolioId));
  const missing = [
    ...new Set(
      [...motions.map((m) => m.proposerId), ...speakers.map((s) => s.portfolio_id)].filter(
        (id): id is string => Boolean(id) && !known.has(id!),
      ),
    ),
  ];
  const countryOf = new Map<string, string>();
  if (missing.length) {
    const { data: rows } = await client.from("portfolios").select("id, country_name").in("id", missing);
    for (const p of (rows ?? []) as Array<{ id: string; country_name: string }>) {
      countryOf.set(p.id, p.country_name);
    }
  }

  return assemble(
    roll,
    motions,
    speakers.map((s) => ({ id: s.id, portfolioId: s.portfolio_id, position: s.position, state: s.state })),
    countryOf,
  );
}
