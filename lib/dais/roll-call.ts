import "server-only";
import type { DaisCommittee } from "@/lib/dais/committee";
import { demoState } from "@/lib/dais/demo-store";
import {
  isTodaysRoll,
  type DaisSessionSummary,
  type RollCallData,
  type RollRow,
  type RollStatus,
} from "@/lib/dais/roll-call-types";
import { createClient } from "@/lib/supabase/server";

const byCountry = (a: RollRow, b: RollRow) =>
  a.country.localeCompare(b.country, "en", { sensitivity: "base" });

/**
 * Splits the committee into the roll and the unallotted pool. A pool country
 * joins the roll once the dais has marked it present.
 */
function split(session: DaisSessionSummary | null, all: RollRow[]): RollCallData {
  const onRoll = (r: RollRow) =>
    r.delegateNames.length > 0 || r.addedByDais || r.status !== "absent";
  const sorted = [...all].sort(byCountry);
  return {
    session,
    rows: sorted.filter(onRoll),
    unallotted: sorted.filter((r) => !onRoll(r)),
  };
}

function demoRollCall(): RollCallData {
  const state = demoState();
  const today = state.sessions.find((s) => s.status === "open" && isTodaysRoll(s.openedAt));
  const session: DaisSessionSummary | null = today
    ? {
        id: today.id,
        number: today.number,
        label: today.label,
        status: today.status,
        rollCallSavedAt: today.rollCallSavedAt,
        openedAt: today.openedAt,
      }
    : null;

  return split(
    session,
    state.portfolios.map((p) => {
      const entry = today?.entries.get(p.id);
      return {
        portfolioId: p.id,
        country: p.country,
        delegateNames: p.delegateNames,
        isObserver: p.isObserver,
        addedByDais: p.addedByDais,
        status: entry?.status ?? "absent",
        arrivedLateAt: entry?.arrivedLateAt ?? null,
      };
    }),
  );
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
 * Today's roll call. Until it is first saved there is no session and every
 * country on it is absent.
 */
export async function getRollCall(committee: DaisCommittee): Promise<RollCallData> {
  if (committee.demo) return demoRollCall();

  const client = await createClient();

  const [{ data: openRow, error: sessionError }, { data: roster, error: rosterError }] =
    await Promise.all([
      client
        .from("dais_sessions")
        .select("id, number, label, status, roll_call_saved_at, opened_at")
        .eq("committee_id", committee.id)
        .eq("status", "open")
        .maybeSingle(),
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

  const open = openRow as SessionRow | null;
  const session: DaisSessionSummary | null =
    open && isTodaysRoll(open.opened_at)
      ? {
          id: open.id,
          number: open.number,
          label: open.label,
          status: open.status,
          rollCallSavedAt: open.roll_call_saved_at,
          openedAt: open.opened_at,
        }
      : null;

  const entries = new Map<string, EntryRow>();
  if (session) {
    const { data, error } = await client
      .from("roll_call_entries")
      .select("portfolio_id, status, arrived_late_at")
      .eq("session_id", session.id);
    if (error) {
      // Showing everyone as absent here could be saved over the real roll.
      console.warn("[meritmun/dais] roll call entries", error);
      throw new Error("The saved roll call could not be loaded. Refresh the page.");
    }
    for (const entry of (data ?? []) as EntryRow[]) entries.set(entry.portfolio_id, entry);
  }

  const all: RollRow[] = ((roster ?? []) as RosterRow[]).map((r) => {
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

  return split(session, all);
}
