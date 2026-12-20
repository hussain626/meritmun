import "server-only";
import type { DaisCommittee } from "@/lib/dais/committee";
import { demoVotes } from "@/lib/dais/demo-store";
import { getRollCall } from "@/lib/dais/roll-call";
import type {
  SavedVote,
  Voter,
  VoteMajority,
  VoteMethod,
  VotingData,
} from "@/lib/dais/voting-types";
import { createClient } from "@/lib/supabase/server";

type VoteRow = {
  id: string;
  subject: string;
  method: VoteMethod;
  majority: VoteMajority;
  yes_count: number;
  no_count: number;
  abstain_count: number;
  needed: number;
  passed: boolean;
  recorded_at: string;
};

/** Who may vote in the committee's current session, and the votes saved in it. */
export async function getVoting(committee: DaisCommittee): Promise<VotingData> {
  const roll = await getRollCall(committee);
  const session = roll.session;

  const voters: Voter[] = roll.rows
    .filter((r) => !r.isObserver && r.status !== "absent")
    .map((r) => ({
      portfolioId: r.portfolioId,
      country: r.country,
      status: r.status as Voter["status"],
    }))
    .sort((a, b) =>
      a.country.localeCompare(b.country, "en", { sensitivity: "base" }),
    );

  if (!session) return { session: null, voters, votes: [] };

  if (committee.demo) {
    return { session, voters, votes: demoVotes(session.id) };
  }

  const client = await createClient();
  const { data, error } = await client
    .from("dais_votes")
    .select(
      "id, subject, method, majority, yes_count, no_count, abstain_count, needed, passed, recorded_at",
    )
    .eq("session_id", session.id)
    .order("recorded_at", { ascending: false });
  if (error) {
    console.warn("[meritmun/dais] votes", error);
    throw new Error(
      "The votes could not be loaded. Check that supabase/meritmungavel.sql has been run, then refresh.",
    );
  }

  const votes: SavedVote[] = ((data ?? []) as VoteRow[]).map((r) => ({
    id: r.id,
    subject: r.subject,
    method: r.method,
    majority: r.majority,
    yes: r.yes_count,
    no: r.no_count,
    abstain: r.abstain_count,
    needed: r.needed,
    passed: r.passed,
    recordedAt: r.recorded_at,
  }));

  return { session, voters, votes };
}
