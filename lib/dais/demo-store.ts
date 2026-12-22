import "server-only";
import type { DaisCommittee } from "@/lib/dais/committee";
import type { CrisisSeverity, CrisisUpdate } from "@/lib/dais/crisis-types";
import type { GslYield } from "@/lib/dais/gsl-types";
import type { MotionKind, MotionStatus } from "@/lib/dais/motions-types";
import type { RollStatus } from "@/lib/dais/roll-call-types";
import {
  checkPlacard,
  checkRollCall,
  fromBallots,
  rollCallCounts,
  voteResult,
  type Ballot,
  type SavedVote,
  type VoteMajority,
  type VoteMethod,
  type Voter,
} from "@/lib/dais/voting-types";

/**
 * In-memory dais data for demo mode (no Supabase), so the portal can be
 * built and previewed offline. Mirrors what the SQL functions in
 * supabase/meritmungavel.sql do. Kept on globalThis so dev reloads keep it.
 */

type DemoPortfolio = {
  id: string;
  country: string;
  delegateNames: string[];
  isObserver: boolean;
  addedByDais: boolean;
};

type DemoSession = {
  id: string;
  number: number;
  label: string | null;
  status: "open" | "closed";
  rollCallSavedAt: string | null;
  openedAt: string;
  entries: Map<string, { status: RollStatus; arrivedLateAt: string | null }>;
};

export type DemoGslEntry = {
  id: string;
  sessionId: string;
  portfolioId: string;
  position: number;
  state: "upcoming" | "speaking" | "spoken";
  yieldTo: GslYield | null;
  yieldPortfolioId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
};

type DemoState = {
  portfolios: DemoPortfolio[];
  sessions: DemoSession[];
  crises?: CrisisUpdate[];
  gsl?: DemoGslEntry[];
  gslTimeS?: number;
  motions?: DemoMotion[];
  modSpeakers?: DemoModSpeaker[];
  votes?: Array<SavedVote & { sessionId: string; ballots: Ballot[] }>;
};

export type DemoMotion = {
  id: string;
  sessionId: string;
  kind: MotionKind;
  proposerId: string | null;
  topic: string;
  totalS: number | null;
  speakerS: number | null;
  status: MotionStatus;
  launchedAt: string | null;
  endedAt: string | null;
  createdAt: string;
};

export type DemoModSpeaker = {
  id: string;
  motionId: string;
  portfolioId: string;
  position: number;
  state: "upcoming" | "speaking" | "spoken";
};

const COMMITTEE: DaisCommittee = {
  id: "demo-unsc",
  slug: "unsc",
  name: "United Nations Security Council",
  abbr: "UNSC",
  agenda: "USA–Iran Conflict",
  type: "specialised",
  isDoubleDelegate: true,
  demo: true,
};

const SEED: Array<[string, RollStatus]> = [
  ["United States", "present_voting"],
  ["United Kingdom", "present_voting"],
  ["France", "present_voting"],
  ["China", "present_voting"],
  ["Russian Federation", "present_voting"],
  ["Pakistan", "present_voting"],
  ["Japan", "present_voting"],
  ["Republic of Korea", "present_voting"],
  ["Brazil", "present_voting"],
  ["Switzerland", "present"],
  ["Slovenia", "present_voting"],
  ["Algeria", "present_voting"],
  ["Guyana", "present"],
  ["Sierra Leone", "present"],
  ["Ecuador", "absent"],
];

/** In the committee's pool, but with nobody allotted: kept off the roll call. */
const UNALLOTTED = ["Denmark", "Greece"];

function seed(): DemoState {
  const portfolios: DemoPortfolio[] = [...SEED.map(([country]) => country), ...UNALLOTTED].map(
    (country, i) => ({
      id: `demo-p-${i + 1}`,
      country,
      delegateNames: i < SEED.length ? [`Sample Delegate ${i + 1}`] : [],
      isObserver: false,
      addedByDais: false,
    }),
  );
  const session: DemoSession = {
    id: "demo-s-1",
    number: 1,
    label: null,
    status: "open",
    rollCallSavedAt: null,
    openedAt: new Date().toISOString(),
    entries: new Map(
      SEED.map(([, status], i) => [`demo-p-${i + 1}`, { status, arrivedLateAt: null }]),
    ),
  };
  return { portfolios, sessions: [session] };
}

const store = globalThis as unknown as { __meritmunDais?: DemoState };

export function demoState(): DemoState {
  store.__meritmunDais ??= seed();
  return store.__meritmunDais;
}

export function demoDaisCommittee(): DaisCommittee {
  return COMMITTEE;
}

export function demoStartSession(label: string | null): string {
  const state = demoState();
  const open = state.sessions.find((s) => s.status === "open");
  if (open) open.status = "closed";
  const number = Math.max(0, ...state.sessions.map((s) => s.number)) + 1;
  const session: DemoSession = {
    id: `demo-s-${number}`,
    number,
    label,
    status: "open",
    rollCallSavedAt: null,
    openedAt: new Date().toISOString(),
    entries: new Map(
      state.portfolios.map((p) => [p.id, { status: "absent" as RollStatus, arrivedLateAt: null }]),
    ),
  };
  state.sessions.push(session);
  return session.id;
}

export function demoSaveRollCall(
  sessionId: string,
  entries: Array<{ portfolioId: string; status: RollStatus }>,
): string | null {
  const session = demoState().sessions.find((s) => s.id === sessionId);
  if (!session) return "That session does not exist.";
  if (session.status === "closed") {
    return "This session is closed. Its roll call can no longer change.";
  }
  const saved = session.rollCallSavedAt !== null;
  const now = new Date().toISOString();

  for (const { portfolioId, status } of entries) {
    const prev = session.entries.get(portfolioId)?.status ?? "absent";
    if (saved && status === "absent" && prev !== "absent") {
      return "Roll call is already saved. A delegation marked present stays present for the day.";
    }
  }
  for (const { portfolioId, status } of entries) {
    const prev = session.entries.get(portfolioId);
    const late =
      saved && (prev?.status ?? "absent") === "absent" && status !== "absent" ? now : null;
    session.entries.set(portfolioId, {
      status,
      arrivedLateAt: prev?.arrivedLateAt ?? late,
    });
  }
  session.rollCallSavedAt ??= now;
  return null;
}

export function demoAddPortfolio(country: string, observer: boolean): void {
  const state = demoState();
  let portfolio = state.portfolios.find(
    (p) => p.country.toLowerCase() === country.toLowerCase(),
  );
  if (!portfolio) {
    portfolio = {
      id: `demo-p-${state.portfolios.length + 1}-${Date.now()}`,
      country,
      delegateNames: [],
      isObserver: observer,
      addedByDais: true,
    };
    state.portfolios.push(portfolio);
  }
  const open = state.sessions.find((s) => s.status === "open");
  if (open && !open.entries.has(portfolio.id)) {
    open.entries.set(portfolio.id, { status: "present", arrivedLateAt: null });
  }
}

function minutesAgo(n: number): string {
  return new Date(Date.now() - n * 60_000).toISOString();
}

function seedCrises(): CrisisUpdate[] {
  return [
    {
      id: "demo-c-3",
      title: "Strait of Hormuz Naval Blockade",
      severity: "critical",
      body: "Commercial shipping lanes have been halted following unannounced naval mines detected near Bandar Abbas. Immediate Council response required.",
      createdAt: minutesAgo(12),
      broadcastAt: null,
      broadcastCount: 0,
    },
    {
      id: "demo-c-2",
      title: "Diplomatic Cable Intercept — Tehran",
      severity: "high",
      body: "Encrypted diplomatic traffic confirms emergency mobilisation of coastal missile batteries across three southern provinces.",
      createdAt: minutesAgo(90),
      broadcastAt: null,
      broadcastCount: 0,
    },
    {
      id: "demo-c-1",
      title: "Emergency Airspace Closure",
      severity: "elevated",
      body: "Civilian aviation authorities have issued a 48-hour NOTAM suspending all commercial overflights in the northern Gulf corridor.",
      createdAt: minutesAgo(155),
      broadcastAt: null,
      broadcastCount: 0,
    },
  ];
}

function crises(): CrisisUpdate[] {
  const state = demoState();
  state.crises ??= seedCrises();
  return state.crises;
}

export function demoCrisisUpdates(): CrisisUpdate[] {
  return [...crises()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function demoAddCrisisUpdate(title: string, severity: CrisisSeverity, body: string): string {
  const id = `demo-c-${Date.now()}`;
  crises().push({
    id,
    title,
    severity,
    body,
    createdAt: new Date().toISOString(),
    broadcastAt: null,
    broadcastCount: 0,
  });
  return id;
}

export function demoBroadcastCrisis(id: string): void {
  const crisis = crises().find((c) => c.id === id);
  if (!crisis) return;
  crisis.broadcastAt = new Date().toISOString();
  crisis.broadcastCount += 1;
}

/* ── General Speakers' List ─────────────────────────────────────────────── */

function seedGsl(): DemoGslEntry[] {
  // Portfolio ids follow SEED: 1 United States, 2 United Kingdom, 3 France,
  // 4 China, 6 Pakistan, 7 Japan, 9 Brazil.
  const entry = (
    n: number,
    portfolio: number,
    state: DemoGslEntry["state"],
    yieldTo: GslYield | null = null,
  ): DemoGslEntry => ({
    id: `demo-g-${n}`,
    sessionId: "demo-s-1",
    portfolioId: `demo-p-${portfolio}`,
    position: n,
    state,
    yieldTo,
    yieldPortfolioId: null,
    startedAt: state === "upcoming" ? null : minutesAgo(8 - n),
    finishedAt: state === "spoken" ? minutesAgo(7 - n) : null,
  });
  return [
    entry(1, 1, "spoken", "chair"),
    entry(2, 6, "spoken", "questions"),
    entry(3, 3, "speaking"),
    entry(4, 2, "upcoming"),
    entry(5, 4, "upcoming"),
    entry(6, 7, "upcoming"),
    entry(7, 9, "upcoming"),
  ];
}

export function demoGsl(): DemoGslEntry[] {
  const state = demoState();
  state.gsl ??= seedGsl();
  return state.gsl;
}

export function demoGslTime(): number {
  return demoState().gslTimeS ?? 90;
}

export function demoSetGslTime(seconds: number): void {
  demoState().gslTimeS = seconds;
}

function openSession(sessionId: string): DemoSession | string {
  const session = demoState().sessions.find((s) => s.id === sessionId);
  if (!session) return "That session does not exist. Refresh the page.";
  if (session.status !== "open") {
    return "This session is closed. Its speakers' list can no longer change.";
  }
  return session;
}

/** Each returns an error message for the dais, or null when done. */
export function demoGslAdd(sessionId: string, portfolioId: string): string | null {
  const session = openSession(sessionId);
  if (typeof session === "string") return session;
  if ((session.entries.get(portfolioId)?.status ?? "absent") === "absent") {
    return "Only delegations marked present on this session's roll call can speak.";
  }
  const list = demoGsl();
  if (
    list.some(
      (g) => g.sessionId === sessionId && g.portfolioId === portfolioId && g.state !== "spoken",
    )
  ) {
    return "That delegation is already on the speakers' list.";
  }
  const position =
    Math.max(0, ...list.filter((g) => g.sessionId === sessionId).map((g) => g.position)) + 1;
  list.push({
    id: `demo-g-${Date.now()}`,
    sessionId,
    portfolioId,
    position,
    state: "upcoming",
    yieldTo: null,
    yieldPortfolioId: null,
    startedAt: null,
    finishedAt: null,
  });
  return null;
}

function demoEntry(id: string): DemoGslEntry | string {
  const entry = demoGsl().find((g) => g.id === id);
  if (!entry) return "That speaker is no longer on the list. Refresh the page.";
  const session = openSession(entry.sessionId);
  return typeof session === "string" ? session : entry;
}

export function demoGslRemove(id: string): string | null {
  const entry = demoEntry(id);
  if (typeof entry === "string") return entry;
  if (entry.state !== "upcoming") return "Only speakers still waiting can be removed.";
  const list = demoGsl();
  list.splice(list.indexOf(entry), 1);
  return null;
}

export function demoGslMove(id: string, direction: -1 | 1): string | null {
  const entry = demoEntry(id);
  if (typeof entry === "string") return entry;
  if (entry.state !== "upcoming") return "Only speakers still waiting can be moved.";
  const queue = demoGsl()
    .filter((g) => g.sessionId === entry.sessionId && g.state === "upcoming")
    .sort((a, b) => a.position - b.position);
  const other = queue[queue.indexOf(entry) + direction];
  if (!other) return null;
  [entry.position, other.position] = [other.position, entry.position];
  return null;
}

export function demoGslYield(
  id: string,
  yieldTo: GslYield,
  yieldPortfolioId: string | null,
): string | null {
  const entry = demoEntry(id);
  if (typeof entry === "string") return entry;
  if (entry.state !== "speaking") return "Only the delegation speaking now can yield.";
  entry.yieldTo = yieldTo;
  entry.yieldPortfolioId = yieldTo === "delegate" ? yieldPortfolioId : null;
  return null;
}

export function demoGslNext(sessionId: string): string | null {
  const session = openSession(sessionId);
  if (typeof session === "string") return session;
  const now = new Date().toISOString();
  const list = demoGsl().filter((g) => g.sessionId === sessionId);
  for (const g of list) {
    if (g.state === "speaking") {
      g.state = "spoken";
      g.finishedAt = now;
    }
  }
  const next = list
    .filter((g) => g.state === "upcoming")
    .sort((a, b) => a.position - b.position)[0];
  if (next) {
    next.state = "speaking";
    next.startedAt = now;
  }
  return null;
}

/* ── Motions and caucuses ──────────────────────────────────────────────── */

function seedMotions(): Pick<DemoState, "motions" | "modSpeakers"> {
  const motion = (
    n: number,
    kind: MotionKind,
    proposer: number,
    topic: string,
    totalS: number,
    speakerS: number | null,
    status: MotionStatus,
    launched = false,
  ): DemoMotion => ({
    id: `demo-m-${n}`,
    sessionId: "demo-s-1",
    kind,
    proposerId: `demo-p-${proposer}`,
    topic,
    totalS,
    speakerS,
    status,
    launchedAt: launched ? minutesAgo(4) : null,
    endedAt: null,
    createdAt: minutesAgo(30 - n * 5),
  });
  const speaker = (n: number, portfolio: number, state: DemoModSpeaker["state"]): DemoModSpeaker => ({
    id: `demo-ms-${n}`,
    motionId: "demo-m-1",
    portfolioId: `demo-p-${portfolio}`,
    position: n,
    state,
  });
  return {
    motions: [
      motion(1, "mod", 3, "Maritime Security in the Strait of Hormuz", 600, 45, "passed", true),
      motion(2, "unmod", 2, "Drafting Working Paper on Ceasefire", 720, null, "pending"),
      motion(3, "cow", 9, "Informal Sanctions Review", 480, null, "failed"),
    ],
    modSpeakers: [
      speaker(1, 3, "spoken"),
      speaker(2, 2, "speaking"),
      speaker(3, 4, "upcoming"),
      speaker(4, 6, "upcoming"),
      speaker(5, 7, "upcoming"),
    ],
  };
}

function motionsState(): { motions: DemoMotion[]; modSpeakers: DemoModSpeaker[] } {
  const state = demoState();
  if (!state.motions) Object.assign(state, seedMotions());
  return { motions: state.motions!, modSpeakers: state.modSpeakers! };
}

export function demoMotions(): { motions: DemoMotion[]; modSpeakers: DemoModSpeaker[] } {
  return motionsState();
}

function checkedMotion(id: string): DemoMotion | string {
  const motion = motionsState().motions.find((m) => m.id === id);
  if (!motion) return "That motion no longer exists. Refresh the page.";
  const session = openSession(motion.sessionId);
  return typeof session === "string" ? session : motion;
}

function isPresent(sessionId: string, portfolioId: string): boolean {
  const session = demoState().sessions.find((s) => s.id === sessionId);
  return (session?.entries.get(portfolioId)?.status ?? "absent") !== "absent";
}

export function demoAddMotion(input: {
  sessionId: string;
  kind: MotionKind;
  proposerId: string | null;
  topic: string;
  totalS: number | null;
  speakerS: number | null;
}): string | null {
  const session = openSession(input.sessionId);
  if (typeof session === "string") return session;
  if (input.proposerId && !isPresent(input.sessionId, input.proposerId)) {
    return "Only a delegation marked present can raise a motion.";
  }
  motionsState().motions.push({
    id: `demo-m-${Date.now()}`,
    sessionId: input.sessionId,
    kind: input.kind,
    proposerId: input.proposerId,
    topic: input.topic,
    totalS: input.kind === "other" ? null : input.totalS,
    speakerS: input.kind === "mod" ? input.speakerS : null,
    status: "pending",
    launchedAt: null,
    endedAt: null,
    createdAt: new Date().toISOString(),
  });
  return null;
}

export function demoSetMotionStatus(id: string, status: MotionStatus): string | null {
  const motion = checkedMotion(id);
  if (typeof motion === "string") return motion;
  if (motion.launchedAt && status !== "passed") {
    return "This caucus has already been launched. Its result can no longer change.";
  }
  motion.status = status;
  return null;
}

export function demoLaunchMotion(id: string): string | null {
  const motion = checkedMotion(id);
  if (typeof motion === "string") return motion;
  if (motion.kind === "other") return "Only caucuses can be launched.";
  if (motion.status !== "passed") return "Record the motion as passed before launching it.";
  if (motion.endedAt) return "This caucus has already ended.";
  if (motion.launchedAt) return null;
  const now = new Date().toISOString();
  const { motions, modSpeakers } = motionsState();
  for (const m of motions) {
    if (m.sessionId === motion.sessionId && m.launchedAt && !m.endedAt) m.endedAt = now;
  }
  motion.launchedAt = now;
  if (motion.kind === "mod" && motion.proposerId) {
    modSpeakers.push({
      id: `demo-ms-${Date.now()}`,
      motionId: motion.id,
      portfolioId: motion.proposerId,
      position: 1,
      state: "upcoming",
    });
  }
  return null;
}

export function demoEndCaucus(id: string): string | null {
  const motion = checkedMotion(id);
  if (typeof motion === "string") return motion;
  if (!motion.launchedAt || motion.endedAt) return null;
  for (const s of motionsState().modSpeakers) {
    if (s.motionId === motion.id && s.state === "speaking") s.state = "spoken";
  }
  motion.endedAt = new Date().toISOString();
  return null;
}

function liveMod(id: string): DemoMotion | string {
  const motion = checkedMotion(id);
  if (typeof motion === "string") return motion;
  if (motion.kind !== "mod" || !motion.launchedAt || motion.endedAt) {
    return "Speakers can only be added to the live moderated caucus.";
  }
  return motion;
}

export function demoModAdd(motionId: string, portfolioId: string): string | null {
  const motion = liveMod(motionId);
  if (typeof motion === "string") return motion;
  if (!isPresent(motion.sessionId, portfolioId)) return "Only delegations marked present can speak.";
  const { modSpeakers } = motionsState();
  const mine = modSpeakers.filter((s) => s.motionId === motionId);
  if (mine.some((s) => s.portfolioId === portfolioId && s.state !== "spoken")) {
    return "That delegation is already in the caucus queue.";
  }
  modSpeakers.push({
    id: `demo-ms-${Date.now()}-${portfolioId}`,
    motionId,
    portfolioId,
    position: Math.max(0, ...mine.map((s) => s.position)) + 1,
    state: "upcoming",
  });
  return null;
}

export function demoModRemove(entryId: string): string | null {
  const { modSpeakers } = motionsState();
  const entry = modSpeakers.find((s) => s.id === entryId);
  if (!entry) return "That speaker is no longer in the queue. Refresh the page.";
  const motion = checkedMotion(entry.motionId);
  if (typeof motion === "string") return motion;
  if (entry.state !== "upcoming") return "Only speakers still waiting can be removed.";
  modSpeakers.splice(modSpeakers.indexOf(entry), 1);
  return null;
}

export function demoModNext(motionId: string): string | null {
  const motion = liveMod(motionId);
  if (typeof motion === "string") return "This is not the live moderated caucus.";
  const mine = motionsState().modSpeakers.filter((s) => s.motionId === motionId);
  for (const s of mine) if (s.state === "speaking") s.state = "spoken";
  const next = mine.filter((s) => s.state === "upcoming").sort((a, b) => a.position - b.position)[0];
  if (next) next.state = "speaking";
  return null;
}

// ── Votes ────────────────────────────────────────────────────────────────

function votesState() {
  const state = demoState();
  state.votes ??= [
    {
      id: "demo-v-1",
      sessionId: "demo-s-1",
      subject: "Amendment 1.1.A — Maritime Buffer Zone",
      method: "placard",
      majority: "simple",
      yes: 9,
      no: 3,
      abstain: 2,
      needed: 7,
      passed: true,
      recordedAt: minutesAgo(25),
      ballots: [],
    },
  ];
  return state.votes;
}

export function demoVotes(sessionId: string): SavedVote[] {
  return votesState()
    .filter((v) => v.sessionId === sessionId)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
}

/** Delegations that may vote in a session, as the SQL counts them. */
function demoVoters(sessionId: string): Voter[] {
  const state = demoState();
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) return [];
  return state.portfolios
    .filter((p) => !p.isObserver)
    .map((p) => ({ p, status: session.entries.get(p.id)?.status ?? "absent" }))
    .filter((x): x is { p: DemoPortfolio; status: Voter["status"] } => x.status !== "absent")
    .map(({ p, status }) => ({ portfolioId: p.id, country: p.country, status }));
}

export function demoRecordVote(input: {
  sessionId: string;
  subject: string;
  method: VoteMethod;
  majority: VoteMajority;
  yes: number;
  no: number;
  abstain: number;
  ballots: Ballot[];
}): string | null {
  const session = openSession(input.sessionId);
  if (typeof session === "string") return session;
  const voters = demoVoters(session.id);

  let { yes, no, abstain } = input;
  if (input.method === "placard") {
    const problem = checkPlacard(voters, yes, no, abstain);
    if (problem) return problem;
  } else {
    const ids = new Set(voters.map((v) => v.portfolioId));
    if (input.ballots.some((b) => !ids.has(b.portfolioId))) {
      return "Only delegations present on the roll call can vote.";
    }
    const votes = fromBallots(input.ballots);
    const problem = checkRollCall(voters, votes);
    if (problem) return problem;
    ({ yes, no, abstain } = rollCallCounts(voters, votes));
  }

  const { needed, passed } = voteResult(input.majority, yes, no);
  votesState().push({
    id: `demo-v-${Date.now()}`,
    sessionId: session.id,
    subject: input.subject,
    method: input.method,
    majority: input.majority,
    yes,
    no,
    abstain,
    needed,
    passed,
    recordedAt: new Date().toISOString(),
    ballots: input.method === "roll_call" ? input.ballots : [],
  });
  return null;
}
