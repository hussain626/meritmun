import "server-only";
import type { DaisSession } from "@/lib/dais/auth";
import { demoDaisCommittee } from "@/lib/dais/demo-store";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type DaisCommittee = {
  id: string;
  slug: string;
  name: string;
  abbr: string;
  agenda: string;
  type: string;
  isDoubleDelegate: boolean;
  /** Sample data in memory (demo server, admin sandbox): never the database. */
  demo: boolean;
};

type CommitteeRow = {
  id: string;
  slug: string;
  name: string;
  abbr: string;
  agenda: string;
  type: string;
  is_double_delegate: boolean | null;
};

const COMMITTEE_COLUMNS = "id, slug, name, abbr, agenda, type, is_double_delegate";

function toCommittee(row: CommitteeRow): DaisCommittee {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    abbr: row.abbr,
    agenda: row.agenda,
    type: row.type,
    isDoubleDelegate: Boolean(row.is_double_delegate),
    demo: false,
  };
}

/**
 * The committee this dais session runs (or, for admin and EB, looks at).
 *
 * - CD / ACD: from their `dais_assignments` row, never from the URL.
 * - Admin: the sample committee (sandbox), never real data.
 * - EB: `?committee=<slug>` when given, otherwise the first committee.
 *
 * Returns null when a CD/ACD has not been seated on a committee yet.
 */
export async function getDaisCommittee(
  session: DaisSession,
  requestedSlug?: string,
): Promise<DaisCommittee | null> {
  if (!isSupabaseConfigured() || session.sandbox) return demoDaisCommittee();

  const client = await createClient();

  if (!session.readOnly) {
    const { data: seat } = await client
      .from("dais_assignments")
      .select("committee_id")
      .eq("profile_id", session.user.id)
      .maybeSingle();
    if (!seat?.committee_id) return null;

    const { data } = await client
      .from("committees")
      .select(COMMITTEE_COLUMNS)
      .eq("id", seat.committee_id)
      .maybeSingle();
    return data ? toCommittee(data as CommitteeRow) : null;
  }

  if (requestedSlug) {
    const { data } = await client
      .from("committees")
      .select(COMMITTEE_COLUMNS)
      .eq("slug", requestedSlug)
      .maybeSingle();
    if (data) return toCommittee(data as CommitteeRow);
  }

  const { data } = await client
    .from("committees")
    .select(COMMITTEE_COLUMNS)
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data ? toCommittee(data as CommitteeRow) : null;
}
