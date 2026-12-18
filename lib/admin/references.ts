import type { DelegateRecord, DelegationRecord, PaymentStatus } from "@/lib/admin/types";

/** One registration that named a reference. */
export type ReferredRegistration = {
  kind: "delegate" | "delegation";
  id: string;
  /** Delegate name, or the delegation's institution. */
  name: string;
  /** Delegate code, or the delegation reference. */
  code: string;
  institution: string;
  /** People this registration brings: 1 (2 with a paid-for co-delegate), or the roster. */
  delegates: number;
  paymentStatus: PaymentStatus;
  createdAt: string;
  /** Exactly as typed on the form. */
  referredBy: string;
  /** For a delegation: the members counted under this reference. */
  members?: ReferredMember[];
};

export type ReferredMember = {
  id: string;
  name: string;
  code: string;
  paymentStatus: PaymentStatus;
  isHead: boolean;
};

/** Everyone who named the same reference (matched ignoring case and spacing). */
export type ReferenceSummary = {
  key: string;
  name: string;
  registrations: number;
  individuals: number;
  delegations: number;
  delegates: number;
  paidDelegates: number;
  items: ReferredRegistration[];
};

export type ReferenceReport = {
  references: ReferenceSummary[];
  /** Registrations (individuals + delegations) with and without a reference. */
  referredRegistrations: number;
  totalRegistrations: number;
};

function capitals(value: string): number {
  return (value.match(/[A-Z]/g) ?? []).length;
}

function keyOf(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Group registrations by who referred them. Co-delegates paid for by someone
 * else count under their payer's reference; delegation members under their
 * own reference if they have one, else the delegation's.
 */
export function buildReferenceReport(
  delegates: DelegateRecord[],
  delegations: DelegationRecord[],
): ReferenceReport {
  const coDelegates = new Map<string, number>();
  const rosters = new Map<string, number>();
  for (const d of delegates) {
    if (d.paidBy) coDelegates.set(d.paidBy, (coDelegates.get(d.paidBy) ?? 0) + 1);
    if (d.delegationId) rosters.set(d.delegationId, (rosters.get(d.delegationId) ?? 0) + 1);
  }

  const registrations: (ReferredRegistration | Omit<ReferredRegistration, "referredBy">)[] = [];
  const referred: ReferredRegistration[] = [];
  const push = (row: Omit<ReferredRegistration, "referredBy">, referredBy?: string | null) => {
    registrations.push(row);
    const value = referredBy?.trim();
    if (value) referred.push({ ...row, referredBy: value });
  };

  for (const d of delegates) {
    if (d.delegationId || d.paidBy) continue;
    push(
      {
        kind: "delegate",
        id: d.id,
        name: d.fullName,
        code: d.delegateCode,
        institution: d.institution,
        delegates: 1 + (coDelegates.get(d.id) ?? 0),
        paymentStatus: d.paymentStatus,
        createdAt: d.createdAt,
      },
      d.referredBy,
    );
  }
  for (const g of delegations) {
    const row = {
      kind: "delegation" as const,
      id: g.id,
      name: g.institutionName,
      code: g.reference,
      institution: g.institutionName,
      delegates: rosters.get(g.id) ?? g.delegationSize,
      paymentStatus: g.paymentStatus,
      createdAt: g.createdAt,
    };
    registrations.push(row);

    // A member with their own reference (e.g. a roster entered by hand from a
    // sheet) counts under it; the rest count under the delegation's.
    const members = delegates.filter((d) => d.delegationId === g.id);
    const byReference = new Map<string, { referredBy: string; members: ReferredMember[] }>();
    for (const m of members) {
      const value = (m.referredBy?.trim() || g.referredBy?.trim()) ?? "";
      if (!value) continue;
      const key = keyOf(value);
      const entry = byReference.get(key) ?? { referredBy: value, members: [] };
      entry.members.push({
        id: m.id,
        name: m.fullName,
        code: m.delegateCode,
        paymentStatus: m.paymentStatus,
        isHead: Boolean(m.isHeadDelegate),
      });
      byReference.set(key, entry);
    }

    if (members.length === 0) {
      const value = g.referredBy?.trim();
      if (value) referred.push({ ...row, referredBy: value });
      continue;
    }
    for (const { referredBy, members: counted } of byReference.values()) {
      referred.push({
        ...row,
        delegates: counted.length,
        referredBy,
        // Head first, then by name.
        members: counted.sort(
          (a, b) => Number(b.isHead) - Number(a.isHead) || a.name.localeCompare(b.name),
        ),
      });
    }
  }

  const groups = new Map<string, ReferenceSummary & { spellings: Map<string, number> }>();
  for (const row of referred) {
    const key = keyOf(row.referredBy);
    const group =
      groups.get(key) ??
      {
        key,
        name: row.referredBy,
        registrations: 0,
        individuals: 0,
        delegations: 0,
        delegates: 0,
        paidDelegates: 0,
        items: [],
        spellings: new Map<string, number>(),
      };
    group.registrations += 1;
    if (row.kind === "delegate") group.individuals += 1;
    else group.delegations += 1;
    group.delegates += row.delegates;
    // Members are paid one by one; without a roster, the registration's status.
    group.paidDelegates += row.members
      ? row.members.filter((m) => m.paymentStatus === "confirmed").length
      : row.paymentStatus === "confirmed"
        ? row.delegates
        : 0;
    group.items.push(row);
    group.spellings.set(row.referredBy, (group.spellings.get(row.referredBy) ?? 0) + 1);
    groups.set(key, group);
  }

  const references = [...groups.values()].map(({ spellings, ...group }) => ({
    ...group,
    // Show the spelling most people typed; on a tie, the capitalised one.
    name: [...spellings].sort(
      (a, b) => b[1] - a[1] || capitals(b[0]) - capitals(a[0]) || a[0].localeCompare(b[0]),
    )[0]![0],
    items: group.items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }));
  references.sort((a, b) => b.delegates - a.delegates || a.name.localeCompare(b.name));

  return {
    references,
    // A delegation split across references still counts once.
    referredRegistrations: new Set(referred.map((r) => `${r.kind}-${r.id}`)).size,
    totalRegistrations: registrations.length,
  };
}
