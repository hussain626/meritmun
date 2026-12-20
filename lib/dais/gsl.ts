import "server-only";
import type { DaisCommittee } from "@/lib/dais/committee";
import { demoGsl, demoGslTime } from "@/lib/dais/demo-store";
import {
  GSL_DEFAULT_TIME_S,
  type GslData,
  type GslDelegation,
  type GslSpeaker,
  type GslYield,
} from "@/lib/dais/gsl-types";
import { getRollCall } from "@/lib/dais/roll-call";
import type { RollCallData, RollStatus } from "@/lib/dais/roll-call-types";
import { createClient } from "@/lib/supabase/server";

type Entry = {
  id: string;
  portfolioId: string;
  position: number;
  state: "upcoming" | "speaking" | "spoken";
  yieldTo: GslYield | null;
  yieldPortfolioId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
};

type SpeakerRow = {
  id: string;
  portfolio_id: string;
  position: number;
  state: Entry["state"];
  yield_to: GslYield | null;
  yield_portfolio_id: string | null;
  started_at: string | null;
  finished_at: string | null;
};

/** Shapes the queue from the session's entries and its roll call. */
function assemble(
  roll: RollCallData,
  entries: Entry[],
  speakingTimeS: number,
  countryOf: Map<string, string>,
): GslData {
  const statusOf = new Map<string, RollStatus>(roll.rows.map((r) => [r.portfolioId, r.status]));
  for (const r of roll.rows) countryOf.set(r.portfolioId, r.country);

  const toSpeaker = (e: Entry): GslSpeaker => ({
    id: e.id,
    portfolioId: e.portfolioId,
    country: countryOf.get(e.portfolioId) ?? "Unknown delegation",
    status: statusOf.get(e.portfolioId) ?? "absent",
    yieldTo: e.yieldTo,
    yieldCountry: e.yieldPortfolioId ? countryOf.get(e.yieldPortfolioId) ?? null : null,
    startedAt: e.startedAt,
    finishedAt: e.finishedAt,
  });

  const eligible: GslDelegation[] = roll.rows
    .filter((r) => r.status !== "absent")
    .map((r) => ({
      portfolioId: r.portfolioId,
      country: r.country,
      status: r.status as GslDelegation["status"],
    }));

  const current = entries.find((e) => e.state === "speaking");
  return {
    session: roll.session,
    speakingTimeS,
    current: current ? toSpeaker(current) : null,
    upcoming: entries
      .filter((e) => e.state === "upcoming")
      .sort((a, b) => a.position - b.position)
      .map(toSpeaker),
    spoken: entries
      .filter((e) => e.state === "spoken")
      .sort((a, b) => (b.finishedAt ?? "").localeCompare(a.finishedAt ?? ""))
      .map(toSpeaker),
    eligible,
  };
}

/**
 * The speakers' list of the committee's open session (else its latest), with
 * the delegations that may be added: those present on that session's roll.
 */
export async function getGsl(committee: DaisCommittee): Promise<GslData> {
  const roll = await getRollCall(committee);
  const sessionId = roll.session?.id;

  if (committee.demo) {
    const entries = sessionId ? demoGsl().filter((g) => g.sessionId === sessionId) : [];
    return assemble(roll, entries, demoGslTime(), new Map());
  }

  const client = await createClient();
  const [{ data: rules }, speakers] = await Promise.all([
    client
      .from("committee_rules")
      .select("gsl_speaking_time_s")
      .eq("committee_id", committee.id)
      .maybeSingle(),
    sessionId
      ? client
          .from("gsl_speakers")
          .select(
            "id, portfolio_id, position, state, yield_to, yield_portfolio_id, started_at, finished_at",
          )
          .eq("session_id", sessionId)
      : Promise.resolve({ data: [] as SpeakerRow[], error: null }),
  ]);

  if (speakers.error) {
    console.warn("[meritmun/dais] gsl", speakers.error);
    throw new Error(
      "The speakers' list could not be loaded. Check that supabase/meritmungavel.sql has been run, then refresh.",
    );
  }

  const entries: Entry[] = ((speakers.data ?? []) as SpeakerRow[]).map((r) => ({
    id: r.id,
    portfolioId: r.portfolio_id,
    position: r.position,
    state: r.state,
    yieldTo: r.yield_to,
    yieldPortfolioId: r.yield_portfolio_id,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
  }));

  // A speaker or yield target no longer on the floor still needs a name.
  const missing = [
    ...new Set(
      entries
        .flatMap((e) => [e.portfolioId, e.yieldPortfolioId])
        .filter((id): id is string => Boolean(id) && !roll.rows.some((r) => r.portfolioId === id)),
    ),
  ];
  const countryOf = new Map<string, string>();
  if (missing.length) {
    const { data } = await client.from("portfolios").select("id, country_name").in("id", missing);
    for (const p of (data ?? []) as Array<{ id: string; country_name: string }>) {
      countryOf.set(p.id, p.country_name);
    }
  }

  const time = (rules as { gsl_speaking_time_s?: number } | null)?.gsl_speaking_time_s;
  return assemble(roll, entries, time ?? GSL_DEFAULT_TIME_S, countryOf);
}
