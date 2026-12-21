import type { DelegateRecord, DelegationRecord, PaymentStatus } from "@/lib/admin/types";

/** A delegate who chose the "with social" fee. */
export type SocialDelegate = {
  id: string;
  name: string;
  code: string;
  email: string;
  phone: string;
  institution: string;
  /** Set when they registered as part of a delegation. */
  delegation: string | null;
  isHead: boolean;
  paymentStatus: PaymentStatus;
  createdAt: string;
};

export type SocialReport = {
  attending: SocialDelegate[];
  /** Everyone registered, to put the social count in context. */
  totalDelegates: number;
};

/**
 * Everyone going to the social: individuals, co-delegates and delegation
 * members each carry their own choice. Older rows default to "with social".
 */
export function buildSocialReport(
  delegates: DelegateRecord[],
  delegations: DelegationRecord[],
): SocialReport {
  const institutions = new Map(delegations.map((g) => [g.id, g.institutionName]));
  const attending = delegates
    .filter((d) => d.withSocial !== false)
    .map((d) => ({
      id: d.id,
      name: d.fullName,
      code: d.delegateCode,
      email: d.email,
      phone: d.phone,
      institution: d.institution,
      delegation: d.delegationId ? (institutions.get(d.delegationId) ?? d.institution) : null,
      isHead: d.isHeadDelegate,
      paymentStatus: d.paymentStatus,
      createdAt: d.createdAt,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { attending, totalDelegates: delegates.length };
}
