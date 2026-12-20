import "server-only";
import type { DaisCommittee } from "@/lib/dais/committee";
import { demoState } from "@/lib/dais/demo-store";
import type {
  DaisSessionSummary,
  RollCallData,
  RollRow,
  RollStatus,
} from "@/lib/dais/roll-call-types";
import { createClient } from "@/lib/supabase/server";

const byCountry = (a: RollRow, b: RollRow) =>
  a.country.localeCompare(b.country, "en", { sensitivity: "base" });

function demoRollCall(sessionId?: string): RollCallData {
  const state = demoState();
  const sessions: DaisSessionSummary[] = [...state.sessions]
    .sort((a, b) => b.number - a.number)
    .map((s) => ({
      id: s.id,
      number: s.number,
      label: s.label,
      status: s.status,
      rollCallSavedAt: s.rollCallSavedAt,
      openedAt: s.openedAt,
    }));
  const chosen =
    state.sessions.find((s) => s.id === sessionId) ??
    state.sessions.find((s) => s.status === "open") ??
    [...state.sessions].sort((a, b) => b.number - a.number)[0];

  const rows: RollRow[] = state.portfolios
    .filter((p) => !chosen || chosen.entries.has(p.id) || chosen.status === "open")
    .map((p) => {
      const entry = chosen?.entries.get(p.id);
      return {
        portfolioId: p.id,
        country: p.country,
        delegateNames: p.delegateNames,
        isObserver: p.isObserver,
        addedByDais: p.addedByDais,
        status: entry?.status ?? "absent",
        arrivedLateAt: entry?.arrivedLateAt ?? null,
      };
    });

  return {
    sessions,
    session: chosen ? sessions.find((s) => s.id === chosen.id) ?? null : null,
    rows: rows.sort(byCountry),
  };
}

type SessionRow = {
  id: string;
  number: number;
  label: string | null;
  status: "open" | "closed";
  roll_call_saved_at: string | null;
  opened_at: string;
};

type RosterRow = {
  portfolio_id: string;
  country_name: string;
  is_observer: boolean;
  added_by_dais: boolean;
  delegate_names: string[] | null;
};

type EntryRow = {
  portfolio_id: string;
  status: RollStatus;
  arrived_late_at: string | null;
};

/**
 * The roll call for one session of a committee: the open session by default,
 * else the latest, or `sessionId` when given (past sessions are read-only).
 * With no session yet, the roster is returned with everyone absent.
 */
export async function getRollCall(
  committee: DaisCommittee,
  sessionId?: string,
): Promise<RollCallData> {
  if (committee.demo) return demoRollCall(sessionId);

  const client = await createClient();

  const [{ data: sessionRows, error: sessionError }, { data: roster, error: rosterError }] =
    await Promise.all([
      client
        .from("dais_sessions")
        .select("id, number, label, status, roll_call_saved_at, opened_at")
        .eq("committee_id", committee.id)
        .order("number", { ascending: false }),
      client
        .from("dais_floor_roster")
        .select("portfolio_id, country_name, is_observer, added_by_dais, delegate_names")
        .eq("committee_id", committee.id),
    ]);

  if (sessionError || rosterError) {
    console.warn("[meritmun/dais] roll call", sessionError ?? rosterError);
    throw new Error(
      "The roll call could not be loaded. Check that supabase/meritmungavel.sql has been run, then refresh.",
    );
  }

  const sessions: DaisSessionSummary[] = ((sessionRows ?? []) as SessionRow[]).map((s) => ({
    id: s.id,
    number: s.number,
    label: s.label,
    status: s.status,
    rollCallSavedAt: s.roll_call_saved_at,
    openedAt: s.opened_at,
  }));

  const session =
    sessions.find((s) => s.id === sessionId) ??
    sessions.find((s) => s.status === "open") ??
    sessions[0] ??
    null;

  const entries = new Map<string, EntryRow>();
  if (session) {
    const { data } = await client
      .from("roll_call_entries")
      .select("portfolio_id, status, arrived_late_at")
      .eq("session_id", session.id);
    for (const entry of (data ?? []) as EntryRow[]) entries.set(entry.portfolio_id, entry);
  }

  // A closed session shows exactly who was on its roll; an open one shows the
  // whole current floor (countries added since it opened join as absent).
  const rows: RollRow[] = ((roster ?? []) as RosterRow[])
    .filter((r) => !session || session.status === "open" || entries.has(r.portfolio_id))
    .map((r) => {
      const entry = entries.get(r.portfolio_id);
      return {
        portfolioId: r.portfolio_id,
        country: r.country_name,
        delegateNames: r.delegate_names ?? [],
        isObserver: r.is_observer,
        addedByDais: r.added_by_dais,
        status: entry?.status ?? "absent",
        arrivedLateAt: entry?.arrived_late_at ?? null,
      };
    });

  return { sessions, session, rows: rows.sort(byCountry) };
}
