import type { Metadata } from "next";
import Image from "next/image";
import meritmunLogo from "@/public/logo.png";
import systemSummitLogo from "@/public/systemsummit-logo.png";
import { PrintToolbar } from "@/components/admin/PrintToolbar";
import { requireAdminSession } from "@/lib/admin/auth";
import {
  listAllotments,
  listCommitteesAdmin,
  listDelegates,
  listDelegations,
  listPortfolios,
} from "@/lib/admin/data";
import { buildDelegationAllotments } from "@/lib/admin/delegation-allotments";
import { formatAdminDate } from "@/lib/utils";
import { AllotmentsCsvButton } from "./AllotmentsCsvButton";

export const metadata: Metadata = {
  title: "Delegation allotments",
  robots: { index: false, follow: false },
};

/**
 * Each delegation's members with their confirmed committee and country, one
 * branded A4 page per delegation, for the head delegate or the school. Pass
 * ?delegation=<id> for one delegation; without it, every delegation prints.
 */
export default async function DelegationAllotmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ delegation?: string }>;
}) {
  // Emails and phone numbers: the Secretariat only.
  await requireAdminSession(["admin", "eb"]);
  const params = await searchParams;

  const [delegations, delegates, allotments, committees, portfolios] = await Promise.all([
    listDelegations(),
    listDelegates(),
    listAllotments(),
    listCommitteesAdmin(),
    listPortfolios(),
  ]);

  const sheets = buildDelegationAllotments({
    delegations: params.delegation
      ? delegations.filter((g) => g.id === params.delegation)
      : delegations,
    delegates,
    allotments,
    committees,
    portfolios,
  });

  const issuedOn = formatAdminDate(new Date().toISOString());
  const title =
    sheets.length === 1 ? `${sheets[0]!.name} · allotments` : "Delegation allotments";

  return (
    <>
      <PrintToolbar title={title}>
        <AllotmentsCsvButton sheets={sheets} />
      </PrintToolbar>

      {sheets.length === 0 ? (
        <p className="p-8 text-sm text-neutral-600">
          {params.delegation
            ? "This delegation has no members yet."
            : "No delegations with members yet."}
        </p>
      ) : null}

      {/* Brand colours print instead of being dropped by the browser. */}
      <style>{`
        @page { size: A4; margin: 12mm; }
        .allot-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      `}</style>

      {sheets.map((s) => (
        <section
          key={s.id}
          className="allot-sheet mx-auto max-w-[60rem] break-after-page px-6 py-8 print:max-w-none print:px-0 print:py-0"
        >
          <header className="flex items-center gap-4 rounded-t-md bg-[#0F430C] px-5 py-4 text-[#F6F3E4]">
            <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-white p-1.5">
              <Image
                src={meritmunLogo}
                alt="MERITMUN"
                className="size-full object-cover object-top"
                priority
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-[11px] font-semibold tracking-[0.25em] uppercase text-[#CFE3B4]">
                MERITMUN III · Delegation allotments
              </p>
              <h1 className="mt-0.5 font-display text-2xl leading-tight font-bold">{s.name}</h1>
              <p className="mt-0.5 text-xs text-[#E5E9D8]">
                Head delegate: {s.headName}
                {s.city ? ` · ${s.city}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="rounded-sm bg-white px-2 py-1">
                <Image src={systemSummitLogo} alt="SystemSummit" className="h-11 w-auto" />
              </span>
              <span className="text-[10px] tracking-wide text-[#CFE3B4]">Powered by SystemSummit</span>
            </div>
          </header>

          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-x border-b border-[#0F430C]/25 bg-[#F6F3E4] px-5 py-2.5 text-xs text-neutral-700">
            <p>
              Reference <span className="font-mono font-semibold text-neutral-900">{s.reference}</span>
            </p>
            <p>
              <span className="font-semibold text-neutral-900">{s.allotted}</span> of{" "}
              <span className="font-semibold text-neutral-900">{s.rows.length}</span>{" "}
              {s.rows.length === 1 ? "delegate" : "delegates"} allotted
            </p>
            <p>Issued {issuedOn}</p>
          </div>

          <table className="mt-4 w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#0F430C] text-left text-[#F6F3E4]">
                <th className="w-9 border border-[#0F430C] px-1 py-2 text-center text-xs font-semibold">#</th>
                <th className="border border-[#0F430C] px-2.5 py-2 font-semibold">Delegate</th>
                <th className="border border-[#0F430C] px-2.5 py-2 font-semibold">Email</th>
                <th className="w-36 border border-[#0F430C] px-2.5 py-2 font-semibold">Phone</th>
                <th className="w-40 border border-[#0F430C] px-2.5 py-2 font-semibold">Committee</th>
                <th className="w-40 border border-[#0F430C] px-2.5 py-2 font-semibold">Allotment</th>
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r, index) => (
                <tr key={r.delegateId} className="break-inside-avoid even:bg-[#EEF3E6]">
                  <td className="border border-neutral-300 px-1 py-2 text-center text-xs tabular-nums text-neutral-500">
                    {index + 1}
                  </td>
                  <td className="border border-neutral-300 px-2.5 py-2">
                    <span className="font-semibold text-neutral-900">{r.name}</span>
                    {r.isHead ? (
                      <span className="ml-1.5 rounded-xs bg-[#0F430C] px-1.5 py-px text-[10px] font-semibold tracking-wide text-[#F6F3E4] uppercase">
                        Head
                      </span>
                    ) : null}
                    <span className="block font-mono text-[10px] text-neutral-500">{r.code}</span>
                  </td>
                  <td className="border border-neutral-300 px-2.5 py-2 break-all text-neutral-800">{r.email}</td>
                  <td className="border border-neutral-300 px-2.5 py-2 whitespace-nowrap tabular-nums text-neutral-800">{r.phone}</td>
                  {r.committee ? (
                    <>
                      <td className="border border-neutral-300 px-2.5 py-2 text-neutral-900">
                        <span className="font-semibold">{r.committee.abbr}</span>
                        <span className="block text-[11px] leading-snug text-neutral-600">{r.committee.name}</span>
                      </td>
                      <td className="border border-neutral-300 px-2.5 py-2 font-semibold text-[#0F430C]">
                        {r.country}
                      </td>
                    </>
                  ) : (
                    <td colSpan={2} className="border border-neutral-300 px-2.5 py-2 text-xs text-neutral-500 italic">
                      Not yet allotted
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          <footer className="mt-4 flex flex-wrap items-end justify-between gap-4 text-[11px] text-neutral-600">
            <p className="max-w-md">
              Allotments shown are confirmed by the Secretariat. Study guides and committee details are on
              meritmun.systemsummit.online.
            </p>
            <p className="font-display font-semibold tracking-[0.2em] text-[#0F430C] uppercase">MERITMUN III</p>
          </footer>
        </section>
      ))}
    </>
  );
}
