import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDemoStore } from "@/lib/admin/demo-store";
import type { PaymentStatus } from "@/lib/admin/types";
import { DELEGATE_COOKIE, readDelegateToken } from "@/lib/delegate/token";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServiceClient } from "@/lib/supabase/server";

/** What the portal knows about a delegate. No email, phone or payment amounts. */
export type PortalDelegate = {
  id: string;
  code: string;
  fullName: string;
  institution: string;
  paymentStatus: PaymentStatus;
  /** Only a confirmed allotment; a draft seat can still move, so it stays hidden. */
  seat: { country: string; committee: string; committeeAbbr: string; agenda: string } | null;
};

function demoDelegate(id: string): PortalDelegate | null {
  const store = getDemoStore();
  const d = store.delegates.find((x) => x.id === id);
  if (!d) return null;
  const allotment = store.allotments.find((a) => a.delegateId === id && a.status === "confirmed");
  const committee = store.committees.find((c) => c.id === allotment?.committeeId);
  const portfolio = store.portfolios.find((p) => p.id === allotment?.portfolioId);
  return {
    id: d.id,
    code: d.delegateCode,
    fullName: d.fullName,
    institution: d.institution,
    paymentStatus: d.paymentStatus,
    seat:
      committee && portfolio
        ? {
            country: portfolio.countryName,
            committee: committee.name,
            committeeAbbr: committee.abbr,
            agenda: committee.agenda,
          }
        : null,
  };
}

async function loadDelegate(id: string): Promise<PortalDelegate | null> {
  if (!isSupabaseConfigured()) return demoDelegate(id);

  const client = createServiceClient();
  if (!client) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");

  const [delegate, allotment] = await Promise.all([
    client
      .from("delegates")
      .select("id, delegate_code, full_name, institution, payment_status")
      .eq("id", id)
      .maybeSingle(),
    client
      .from("allotments")
      .select("committee_id, portfolio_id")
      .eq("delegate_id", id)
      .eq("status", "confirmed")
      .maybeSingle(),
  ]);
  if (delegate.error) throw delegate.error;
  if (allotment.error) throw allotment.error;
  if (!delegate.data) return null;

  let seat: PortalDelegate["seat"] = null;
  if (allotment.data) {
    const [committee, portfolio] = await Promise.all([
      client
        .from("committees")
        .select("name, abbr, agenda")
        .eq("id", allotment.data.committee_id)
        .maybeSingle(),
      client
        .from("portfolios")
        .select("country_name")
        .eq("id", allotment.data.portfolio_id)
        .maybeSingle(),
    ]);
    if (committee.error) throw committee.error;
    if (portfolio.error) throw portfolio.error;
    if (committee.data && portfolio.data) {
      seat = {
        country: String(portfolio.data.country_name),
        committee: String(committee.data.name),
        committeeAbbr: String(committee.data.abbr),
        agenda: String(committee.data.agenda ?? ""),
      };
    }
  }

  const row = delegate.data;
  return {
    id: String(row.id),
    code: String(row.delegate_code),
    fullName: String(row.full_name).trim(),
    institution: String(row.institution ?? ""),
    paymentStatus: row.payment_status as PaymentStatus,
    seat,
  };
}

/** The signed-in delegate, or null. Cached for the request. */
export const getDelegate = cache(async (): Promise<PortalDelegate | null> => {
  const id = readDelegateToken((await cookies()).get(DELEGATE_COOKIE)?.value);
  return id ? loadDelegate(id) : null;
});

export async function requireDelegate(): Promise<PortalDelegate> {
  const delegate = await getDelegate();
  if (!delegate) redirect("/delegate/login");
  return delegate;
}
