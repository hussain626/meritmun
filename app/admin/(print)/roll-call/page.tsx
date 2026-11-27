import type { Metadata } from "next";
import Image from "next/image";
import meritmunLogo from "@/public/logo.png";
import systemSummitLogo from "@/public/systemsummit-logo.png";
import { PrintToolbar } from "@/components/admin/PrintToolbar";
import {
  listAllotments,
  listCommitteesAdmin,
  listDelegates,
  listDelegations,
  listPortfolios,
} from "@/lib/admin/data";
import { buildSeatMatrix } from "@/lib/admin/seat-matrix";

export const metadata: Metadata = {
  title: "Roll Call",
  robots: { index: false, follow: false },
};

const SESSION_CHOICES = [4, 6, 8, 10, 12];

/** A blank to fill in by hand. */
function Field({ label }: { label: string }) {
  return (
    <p className="flex items-end gap-2">
      <span className="font-semibold tracking-wide uppercase text-[#0F430C]">{label}</span>
      <span className="h-4 flex-1 border-b border-neutral-500" />
    </p>
  );
}

function Signature({ label }: { label: string }) {
  return (
    <p className="w-52">
      <span className="block h-7 border-b border-neutral-500" />
      <span className="mt-1 block text-center">{label}</span>
    </p>
  );
}

export default async function RollCallPage({
  searchParams,
}: {
  searchParams: Promise<{ committee?: string; sessions?: string }>;
}) {
  const params = await searchParams;
  const sessions = SESSION_CHOICES.includes(Number(params.sessions))
    ? Number(params.sessions)
    : 8;

  const [committees, portfolios, allotments, delegates, delegations] =
    await Promise.all([
      listCommitteesAdmin(),
      listPortfolios(),
      listAllotments(),
      listDelegates(),
      listDelegations(),
    ]);

  const matrix = buildSeatMatrix({
    committees,
    portfolios,
    // Printed sheets list issued seats only, drafts can still move.
    allotments: allotments.filter((a) => a.status === "confirmed"),
    delegates,
    delegations,
  }).filter(
    (c) =>
      (!params.committee || c.committee.id === params.committee) &&
      c.taken > 0,
  );

  const query = (n: number) =>
    `?${params.committee ? `committee=${params.committee}&` : ""}sessions=${n}`;

  return (
    <>
      <PrintToolbar title="Roll-call sheets">
        <span className="text-sm text-neutral-600">Sessions:</span>
        {SESSION_CHOICES.map((n) => (
          <a
            key={n}
            href={query(n)}
            className={
              n === sessions
                ? "text-sm font-semibold underline"
                : "text-sm text-neutral-600 hover:underline"
            }
          >
            {n}
          </a>
        ))}
      </PrintToolbar>

      {matrix.length === 0 ? (
        <p className="p-8 text-sm text-neutral-600">
          No issued seats yet, issue allotments first.
        </p>
      ) : null}

      {/* Landscape A4 keeps up to twelve session columns readable, and the
          brand colours print instead of being dropped by the browser. */}
      <style>{`
        @page { size: A4 landscape; margin: 10mm; }
        .roll-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      `}</style>

      {matrix.map((c) => {
        const seated = [...c.seats, ...c.offPool]
          .filter((s) => s.holder)
          .sort(
            (a, b) =>
              a.portfolio.countryName.localeCompare(b.portfolio.countryName) ||
              (a.slot ?? 1) - (b.slot ?? 1),
          );
        const countries = new Set(seated.map((s) => s.portfolio.id)).size;
        return (
          <section
            key={c.committee.id}
            className="roll-sheet mx-auto max-w-[72rem] break-after-page px-6 py-8 print:max-w-none print:px-0 print:py-0"
          >
            <header className="flex items-center gap-4 rounded-t-md bg-[#0F430C] px-5 py-3.5 text-[#F6F3E4]">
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
                  MERITMUN III · Roll call
                </p>
                <h1 className="mt-0.5 font-display text-2xl leading-tight font-bold">
                  {c.committee.name}{" "}
                  <span className="font-semibold text-[#CFE3B4]">({c.committee.abbr})</span>
                </h1>
                {c.committee.agenda ? (
                  <p className="mt-0.5 line-clamp-1 text-xs text-[#E5E9D8]">
                    Agenda: {c.committee.agenda}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="rounded-sm bg-white px-2 py-1">
                  <Image src={systemSummitLogo} alt="SystemSummit" className="h-11 w-auto" />
                </span>
                <span className="text-[10px] tracking-wide text-[#CFE3B4]">Powered by SystemSummit</span>
              </div>
            </header>

            <div className="grid grid-cols-[repeat(4,minmax(0,1fr))] gap-4 border-x border-b border-[#0F430C]/25 bg-[#F6F3E4] px-5 py-2.5 text-xs">
              <Field label="Date" />
              <Field label="Chair" />
              <Field label="Rapporteur" />
              <p className="self-end text-right text-neutral-700">
                <span className="font-semibold text-neutral-900">{seated.length}</span>{" "}
                {seated.length === 1 ? "delegate" : "delegates"} ·{" "}
                <span className="font-semibold text-neutral-900">{countries}</span>{" "}
                {countries === 1 ? "country" : "countries"}
                {c.committee.isDoubleDelegate ? " · double delegation" : ""}
              </p>
            </div>

            <table className="mt-3 w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[#0F430C] text-[#F6F3E4]">
                  <th className="w-9 border border-[#0F430C] px-1 py-1.5 text-center text-xs font-semibold">
                    #
                  </th>
                  <th className="w-52 border border-[#0F430C] px-2.5 py-1.5 text-left font-semibold">
                    Country
                  </th>
                  <th className="border border-[#0F430C] px-2.5 py-1.5 text-left font-semibold">
                    Delegate
                  </th>
                  {Array.from({ length: sessions }, (_, i) => (
                    <th
                      key={i}
                      className="w-14 border border-[#0F430C] px-1 py-1 text-center font-semibold"
                    >
                      <span className="block text-[8px] font-medium tracking-[0.15em] uppercase text-[#CFE3B4]">
                        Session
                      </span>
                      <span className="block font-display text-base leading-tight">{i + 1}</span>
                      <span className="block text-[9px] font-normal tracking-wide text-[#CFE3B4]">
                        P · PV · A
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {seated.map((seat, index) => (
                  <tr
                    key={`${seat.portfolio.id}-${seat.slot ?? 1}`}
                    className="break-inside-avoid even:bg-[#EEF3E6]"
                  >
                    <td className="border border-neutral-300 px-1 py-2 text-center text-xs tabular-nums text-neutral-500">
                      {index + 1}
                    </td>
                    <td className="border border-neutral-300 px-2.5 py-2 font-semibold text-neutral-900">
                      {seat.portfolio.countryName}
                      {seat.slot ? (
                        <span className="ml-1.5 rounded-xs bg-[#0F430C]/10 px-1 py-px text-[10px] font-medium text-[#0F430C]">
                          {seat.slot} of 2
                        </span>
                      ) : null}
                    </td>
                    <td className="border border-neutral-300 px-2.5 py-2 text-neutral-800">
                      {seat.holder!.delegate.fullName}
                    </td>
                    {Array.from({ length: sessions }, (_, i) => (
                      <td key={i} className="border border-neutral-300" />
                    ))}
                  </tr>
                ))}
                <tr className="break-inside-avoid bg-[#F6F3E4] font-semibold">
                  <td
                    colSpan={3}
                    className="border border-neutral-300 px-2.5 py-2 text-right text-xs tracking-wide uppercase text-neutral-700"
                  >
                    Present (out of {seated.length})
                  </td>
                  {Array.from({ length: sessions }, (_, i) => (
                    <td key={i} className="border border-neutral-300" />
                  ))}
                </tr>
              </tbody>
            </table>

            <footer className="mt-4 flex flex-wrap items-end justify-between gap-6 text-xs text-neutral-600">
              <ul className="flex flex-wrap gap-2">
                {[
                  ["P", "Present"],
                  ["PV", "Present and voting"],
                  ["A", "Absent"],
                ].map(([code, label]) => (
                  <li key={code} className="flex items-center gap-1.5">
                    <span className="rounded-xs bg-[#0F430C] px-1.5 py-0.5 font-semibold text-[#F6F3E4]">
                      {code}
                    </span>
                    {label}
                  </li>
                ))}
              </ul>
              <div className="flex gap-8">
                <Signature label="Chair signature" />
                <Signature label="Rapporteur signature" />
              </div>
            </footer>
          </section>
        );
      })}
    </>
  );
}
