/**
 * Procedural maths for the dais portal (details-daisportal.md §5.1).
 * Pure functions: shared by server actions and the UI.
 */

export function simpleMajority(base: number): number {
  return Math.floor(base / 2) + 1;
}

export function twoThirds(base: number): number {
  return Math.ceil((base * 2) / 3);
}

export function quorumRequired(members: number, quorumFraction: number): number {
  return Math.ceil(members * quorumFraction);
}

export type Attendance = {
  members: number;
  present: number;
  presentVoting: number;
  quorumFraction: number;
};

export function attendanceSummary(a: Attendance) {
  const quorum = quorumRequired(a.members, a.quorumFraction);
  return {
    absent: a.members - a.present,
    presentOnly: a.present - a.presentVoting,
    quorum,
    quorumMet: a.present >= quorum,
    // Majorities are shown against those present, as a guide. The vote
    // result itself uses its own base (yes + no).
    // With nobody present there is no majority to reach.
    simple: a.present > 0 ? simpleMajority(a.present) : 0,
    twoThirds: a.present > 0 ? twoThirds(a.present) : 0,
  };
}
