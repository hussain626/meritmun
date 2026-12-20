/** Shared (client-safe) voting types and the rules every vote is checked against. */

import { simpleMajority, twoThirds } from "@/lib/dais/procedure";
import type { DaisSessionSummary } from "@/lib/dais/roll-call-types";

export type VoteMethod = "placard" | "roll_call";
export type VoteMajority = "simple" | "two_thirds";
export type BallotChoice =
  "yes" | "no" | "abstain" | "yes_rights" | "no_rights" | "pass";

export const BALLOT_CHOICES: BallotChoice[] = [
  "yes",
  "no",
  "abstain",
  "yes_rights",
  "no_rights",
  "pass",
];
export const ROUND_TWO_CHOICES: BallotChoice[] = [
  "yes",
  "no",
  "yes_rights",
  "no_rights",
];

export const BALLOT_LABELS: Record<BallotChoice, string> = {
  yes: "Yes",
  no: "No",
  abstain: "Abstain",
  yes_rights: "Yes w/ Rights",
  no_rights: "No w/ Rights",
  pass: "Pass",
};

export const METHOD_LABELS: Record<VoteMethod, string> = {
  placard: "Placard Method",
  roll_call: "Roll Call Method",
};

export const MAJORITY_LABELS: Record<VoteMajority, string> = {
  simple: "Simple Majority",
  two_thirds: "2/3 Majority",
};

/** A delegation that may vote: present on the roll call and not an observer. */
export type Voter = {
  portfolioId: string;
  country: string;
  status: "present" | "present_voting";
};

export type Ballot = {
  portfolioId: string;
  round: 1 | 2;
  choice: BallotChoice;
};

export type SavedVote = {
  id: string;
  subject: string;
  method: VoteMethod;
  majority: VoteMajority;
  yes: number;
  no: number;
  abstain: number;
  needed: number;
  passed: boolean;
  recordedAt: string;
};

export type VotingData = {
  session: DaisSessionSummary | null;
  voters: Voter[]; // in roll-call order (by country name)
  votes: SavedVote[]; // newest first
};

export const SUBJECT_MAX = 200;

/** Abstentions are left out: the majority is of yes + no. */
export function voteResult(majority: VoteMajority, yes: number, no: number) {
  const base = yes + no;
  const needed =
    base > 0
      ? majority === "two_thirds"
        ? twoThirds(base)
        : simpleMajority(base)
      : 0;
  return { base, needed, passed: base > 0 && yes >= needed };
}

/** A placard count's problem for the dais, or null when it can be saved. */
export function checkPlacard(
  voters: Voter[],
  yes: number,
  no: number,
  abstain: number,
): string | null {
  if ([yes, no, abstain].some((n) => !Number.isInteger(n) || n < 0)) {
    return "Counts must be whole numbers, zero or more.";
  }
  if (voters.length === 0)
    return "No delegation is marked present. Take the roll call first.";
  if (yes + no + abstain > voters.length) {
    return `That is more votes than delegations present (${voters.length}). Check the counts.`;
  }
  const presentOnly = voters.filter((v) => v.status === "present").length;
  if (abstain > presentOnly) {
    return presentOnly === 0
      ? "Every delegation is Present & Voting, so none can abstain."
      : `Only delegations marked Present can abstain, and ${presentOnly} ${presentOnly === 1 ? "is" : "are"}.`;
  }
  return null;
}

/** One delegation's roll-call vote: round 1, and round 2 if it passed. */
export type RollVote = {
  first: BallotChoice | null;
  second: BallotChoice | null;
};

export function finalChoice(v: RollVote | undefined): BallotChoice | null {
  if (!v?.first) return null;
  return v.first === "pass" ? v.second : v.first;
}

export function rollCallCounts(voters: Voter[], votes: Map<string, RollVote>) {
  let yes = 0;
  let no = 0;
  let abstain = 0;
  let passed = 0;
  let missing = 0;
  for (const voter of voters) {
    const v = votes.get(voter.portfolioId);
    const choice = finalChoice(v);
    if (choice === "yes" || choice === "yes_rights") yes += 1;
    else if (choice === "no" || choice === "no_rights") no += 1;
    else if (choice === "abstain") abstain += 1;
    else if (v?.first === "pass") passed += 1;
    else missing += 1;
  }
  return { yes, no, abstain, passed, missing };
}

/** A roll-call vote's problem for the dais, or null when it can be saved. */
export function checkRollCall(
  voters: Voter[],
  votes: Map<string, RollVote>,
): string | null {
  if (voters.length === 0)
    return "No delegation is marked present. Take the roll call first.";
  for (const voter of voters) {
    const v = votes.get(voter.portfolioId);
    if (!v) continue;
    if (v.first === "abstain" && voter.status === "present_voting") {
      return `${voter.country} is Present & Voting and cannot abstain.`;
    }
    if (
      v.second &&
      (v.first !== "pass" || !ROUND_TWO_CHOICES.includes(v.second))
    ) {
      return `${voter.country}: in round 2 only those who passed vote, and only yes or no.`;
    }
  }
  const { passed, missing } = rollCallCounts(voters, votes);
  if (missing > 0) {
    return `${missing} ${missing === 1 ? "delegation has" : "delegations have"} no vote yet.`;
  }
  if (passed > 0) {
    return `${passed} ${passed === 1 ? "delegation" : "delegations"} passed. Open Round 2 and take ${passed === 1 ? "its" : "their"} vote.`;
  }
  return null;
}

export function toBallots(votes: Map<string, RollVote>): Ballot[] {
  const out: Ballot[] = [];
  for (const [portfolioId, v] of votes) {
    if (!v.first) continue;
    out.push({ portfolioId, round: 1, choice: v.first });
    if (v.first === "pass" && v.second)
      out.push({ portfolioId, round: 2, choice: v.second });
  }
  return out;
}

export function fromBallots(ballots: Ballot[]): Map<string, RollVote> {
  const votes = new Map<string, RollVote>();
  for (const b of ballots) {
    const v = votes.get(b.portfolioId) ?? { first: null, second: null };
    if (b.round === 1) v.first = b.choice;
    else v.second = b.choice;
    votes.set(b.portfolioId, v);
  }
  return votes;
}
