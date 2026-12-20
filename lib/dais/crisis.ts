import "server-only";
import type { DaisCommittee } from "@/lib/dais/committee";
import type { CrisisSeverity, CrisisUpdate } from "@/lib/dais/crisis-types";
import { demoCrisisUpdates } from "@/lib/dais/demo-store";
import { createClient } from "@/lib/supabase/server";

type CrisisRow = {
  id: string;
  title: string;
  severity: CrisisSeverity;
  body: string;
  created_at: string;
  broadcast_at: string | null;
  broadcast_count: number;
};

const COLUMNS = "id, title, severity, body, created_at, broadcast_at, broadcast_count";

function toUpdate(row: CrisisRow): CrisisUpdate {
  return {
    id: row.id,
    title: row.title,
    severity: row.severity,
    body: row.body,
    createdAt: row.created_at,
    broadcastAt: row.broadcast_at,
    broadcastCount: row.broadcast_count,
  };
}

/** The committee's crisis log, newest first. Throws when the table is missing. */
export async function listCrisisUpdates(committee: DaisCommittee): Promise<CrisisUpdate[]> {
  if (committee.demo) return demoCrisisUpdates();

  const client = await createClient();
  const { data, error } = await client
    .from("crisis_updates")
    .select(COLUMNS)
    .eq("committee_id", committee.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.warn("[meritmun/dais] crisis log", error);
    throw new Error(
      "The crisis log could not be loaded. Check that supabase/meritmungavel.sql has been run, then refresh.",
    );
  }
  return ((data ?? []) as CrisisRow[]).map(toUpdate);
}

/** One crisis update, if the caller may view its committee (RLS decides). */
export async function getCrisisUpdate(
  id: string,
  committee: DaisCommittee,
): Promise<CrisisUpdate | null> {
  if (committee.demo) {
    return demoCrisisUpdates().find((c) => c.id === id) ?? null;
  }
  const client = await createClient();
  const { data } = await client.from("crisis_updates").select(COLUMNS).eq("id", id).maybeSingle();
  return data ? toUpdate(data as CrisisRow) : null;
}
