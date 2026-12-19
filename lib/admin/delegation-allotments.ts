import type {
  AllotmentRecord,
  CommitteeAdminRecord,
  DelegateRecord,
  DelegationRecord,
  PaymentStatus,
  Portfolio,
} from "@/lib/admin/types";

/** One delegation member and the seat they were issued, if any. */
export type DelegationAllotmentRow = {
  delegateId: string;
  name: string;
  isHead: boolean;
  code: string;
  email: string;
  phone: string;
  paymentStatus: PaymentStatus;
  /** Set only for a confirmed (issued) allotment: drafts can still move. */
  committee: { name: string; abbr: string } | null;
  country: string | null;
};

export type DelegationAllotmentSheet = {
  id: string;
  name: string;
  reference: string;
  city: string;
  headName: string;
  rows: DelegationAllotmentRow[];
  allotted: number;
};

/**
 * Each delegation's members with their confirmed committee and country, head
 * first, then by name. Delegations with no members are left out.
 */
export function buildDelegationAllotments(input: {
  delegations: DelegationRecord[];
  delegates: DelegateRecord[];
  allotments: AllotmentRecord[];
  committees: CommitteeAdminRecord[];
  portfolios: Portfolio[];
}): DelegationAllotmentSheet[] {
  const committees = new Map(input.committees.map((c) => [c.id, c]));
  const portfolios = new Map(input.portfolios.map((p) => [p.id, p]));
  const issued = new Map(
    input.allotments.filter((a) => a.status === "confirmed").map((a) => [a.delegateId, a]),
  );

  return input.delegations
    .map((g) => {
      const rows = input.delegates
        .filter((d) => d.delegationId === g.id)
        .map((d): DelegationAllotmentRow => {
          const seat = issued.get(d.id);
          const committee = seat ? committees.get(seat.committeeId) : undefined;
          const portfolio = seat ? portfolios.get(seat.portfolioId) : undefined;
          return {
            delegateId: d.id,
            name: d.fullName,
            isHead: d.isHeadDelegate,
            code: d.delegateCode,
            email: d.email,
            phone: d.phone,
            paymentStatus: d.paymentStatus,
            committee: committee ? { name: committee.name, abbr: committee.abbr } : null,
            country: portfolio?.countryName ?? null,
          };
        })
        .sort((a, b) => Number(b.isHead) - Number(a.isHead) || a.name.localeCompare(b.name));
      return {
        id: g.id,
        name: g.institutionName,
        reference: g.reference,
        city: g.institutionCity,
        headName: g.headName,
        rows,
        allotted: rows.filter((r) => r.committee).length,
      };
    })
    .filter((s) => s.rows.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}
