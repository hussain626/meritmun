"use server";

import {
  authorizeDais,
  daisDbMessage,
  refreshDais,
} from "@/lib/dais/action-helpers";
import { demoRecordVote } from "@/lib/dais/demo-store";
import type { DaisActionResult } from "@/lib/dais/roll-call-types";
import {
  BALLOT_CHOICES,
  SUBJECT_MAX,
  type Ballot,
  type VoteMajority,
  type VoteMethod,
} from "@/lib/dais/voting-types";
import { createClient } from "@/lib/supabase/server";

export type FinalizeVoteInput = {
  sessionId: string;
  subject: string;
  method: VoteMethod;
  majority: VoteMajority;
  yes: number;
  no: number;
  abstain: number;
  ballots: Ballot[];
};

/** Save a finalized vote: placard counts, or every roll-call ballot. */
export async function finalizeVote(
  input: FinalizeVoteInput,
): Promise<DaisActionResult> {
  const auth = await authorizeDais();
  if (!auth.ok) return auth;

  const subject = String(input?.subject ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (!input?.sessionId)
    return { ok: false, message: "Take and save the roll call first, then vote." };
  if (!subject || subject.length > SUBJECT_MAX) {
    return {
      ok: false,
      message: `Name what is being voted on, in up to ${SUBJECT_MAX} characters.`,
    };
  }
  if (
    !["placard", "roll_call"].includes(input.method) ||
    !["simple", "two_thirds"].includes(input.majority)
  ) {
    return { ok: false, message: "Pick a voting method and a majority." };
  }
  const ballots = Array.isArray(input.ballots)
    ? input.ballots.filter(
        (b) =>
          b &&
          typeof b.portfolioId === "string" &&
          (b.round === 1 || b.round === 2) &&
          BALLOT_CHOICES.includes(b.choice),
      )
    : [];
  const count = (n: unknown) => (Number.isInteger(n) ? (n as number) : -1);
  const clean = {
    sessionId: input.sessionId,
    subject,
    method: input.method,
    majority: input.majority,
    yes: count(input.yes),
    no: count(input.no),
    abstain: count(input.abstain),
    ballots: input.method === "roll_call" ? ballots : [],
  };

  if (auth.committee.demo) {
    const error = demoRecordVote(clean);
    if (error) return { ok: false, message: error };
    refreshDais();
    return { ok: true, message: "Vote finalized and saved." };
  }

  const client = await createClient();
  const { error } = await client.rpc("dais_record_vote", {
    target_session: clean.sessionId,
    vote_subject: clean.subject,
    vote_method: clean.method,
    vote_majority: clean.majority,
    yes_votes: clean.yes,
    no_votes: clean.no,
    abstain_votes: clean.abstain,
    ballots: clean.ballots.map((b) => ({
      portfolio: b.portfolioId,
      round: b.round,
      choice: b.choice,
    })),
  });
  if (error) {
    console.warn("[meritmun/dais] dais_record_vote", error);
    return {
      ok: false,
      message: daisDbMessage(error, "The vote could not be saved. Try again."),
    };
  }
  refreshDais();
  return { ok: true, message: "Vote finalized and saved." };
}
