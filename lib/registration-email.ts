import { owedAmount, owedAmountTotal } from "@/lib/admin/fees";
import type {
  BankAccount,
  DelegateRecord,
  DelegationRecord,
  PricingSettings,
} from "@/lib/admin/types";
import {
  sendDelegationRegistrationConfirmation,
  sendRegistrationConfirmation,
  type SendResult,
} from "@/lib/email/send";
import { paymentUploadUrl } from "@/lib/payment-link";

export type RegistrationEmailContext = {
  pricing: PricingSettings;
  bankAccounts: BankAccount[];
  /** Every delegate, so a delegation's roster and total can be worked out. */
  delegates: DelegateRecord[];
};

/**
 * (Re)send the registration email: amount due, bank accounts and the
 * screenshot upload link. Shared by the admin "Resend email" button and the
 * job that retries emails the provider refused (e.g. over the daily quota).
 * No auth check here: callers must do their own.
 */
export async function sendRegistrationEmailFor(
  target:
    | { kind: "delegate"; delegate: DelegateRecord }
    | { kind: "delegation"; delegation: DelegationRecord },
  ctx: RegistrationEmailContext,
): Promise<SendResult> {
  const { pricing } = ctx;
  const active = ctx.bankAccounts.filter((b) => b.isActive);

  if (target.kind === "delegate") {
    const d = target.delegate;
    return sendRegistrationConfirmation({
      to: d.email,
      fullName: d.fullName,
      reference: d.reference,
      delegateCode: d.delegateCode,
      feeAmount: owedAmount(d.quotedAmount, d.feeType, pricing, d.withSocial ?? true),
      currency: pricing.currency,
      bankAccounts: active,
      uploadUrl: paymentUploadUrl("delegate", d.id),
      related: { type: "delegate", id: d.id },
    });
  }

  const g = target.delegation;
  const roster = ctx.delegates.filter((d) => d.delegationId === g.id);
  const total = owedAmountTotal(
    g.quotedAmount,
    roster.reduce(
      (sum, m) => sum + owedAmount(m.quotedAmount, m.feeType, pricing, m.withSocial ?? true),
      0,
    ) + pricing.delegationFee,
  );
  return sendDelegationRegistrationConfirmation({
    to: g.headEmail,
    headName: g.headName,
    institutionName: g.institutionName,
    reference: g.reference,
    members: roster.map((m) => ({ fullName: m.fullName, delegateCode: m.delegateCode })),
    feeAmount: total,
    currency: pricing.currency,
    bankAccounts: active,
    uploadUrl: paymentUploadUrl("delegation", g.id),
    related: { type: "delegation", id: g.id },
  });
}
