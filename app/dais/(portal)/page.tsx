import type { ReactNode } from "react";
import { CommitteeHeader } from "@/components/dais/CommitteeHeader";
import { NotSeated } from "@/components/dais/NotSeated";
import { LiveSessionCard } from "@/components/dais/LiveSessionCard";
import { QuickActions } from "@/components/dais/QuickActions";
import { daisType } from "@/components/dais/styles";
import { requireDaisSession } from "@/lib/dais/auth";
import { getDaisCommittee } from "@/lib/dais/committee";
import { getDaisDashboard } from "@/lib/dais/dashboard";
import { attendanceSummary } from "@/lib/dais/procedure";
import { cn } from "@/lib/utils";

export const metadata = { title: "Dais Dashboard" };

function StatCard({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note: string;
}) {
  return (
    <div className="flex h-full flex-col justify-between gap-2 rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-card) p-6">
      <span
        className={cn(daisType.labelSm, "uppercase tracking-wider text-(--dais-on-surface-variant)")}
      >
        {label}
      </span>
      {value}
      <span className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>{note}</span>
    </div>
  );
}

function BigNumber({ children }: { children: ReactNode }) {
  return (
    <span className={cn(daisType.displayLg, "tabular-nums text-(--dais-primary)")}>
      {children}
    </span>
  );
}

export default async function DaisDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ committee?: string }>;
}) {
  const params = await searchParams;
  const session = await requireDaisSession();
  const daisCommittee = await getDaisCommittee(session, params.committee);
  if (!daisCommittee) return <NotSeated />;

  const data = await getDaisDashboard(daisCommittee);
  const { committee, attendance } = data;
  const summary = attendanceSummary(attendance);

  return (
    <div className="flex flex-1 flex-col gap-8">
      <CommitteeHeader
        conferenceLabel={data.conferenceLabel}
        committeeName={committee.name}
        subline={`Agenda: ${committee.agenda} · ${committee.format} · ${committee.dates}`}
        sessionNumber={data.session?.number ?? null}
        sessionOpen={data.session?.open ?? false}
        readOnly={session.readOnly}
        notice={data.setupError}
      />

      <section
        aria-label="Committee attendance and thresholds"
        className="grid shrink-0 grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label="Present Delegates"
          value={<BigNumber>{attendance.present}</BigNumber>}
          note={
            summary.absent === 0
              ? "Full committee on the floor"
              : `${summary.absent} absent from floor`
          }
        />
        <StatCard
          label="Present & Voting"
          value={<BigNumber>{attendance.presentVoting}</BigNumber>}
          note={`${summary.presentOnly} Present (may abstain)`}
        />
        <StatCard
          label="Total Committee"
          value={<BigNumber>{attendance.members}</BigNumber>}
          note={`${committee.shortName} · ${committee.seatNote}`}
        />
        <StatCard
          label="Quorum & Majorities"
          value={
            <div className="flex items-baseline gap-4">
              <span className={cn(daisType.headlineLg, "tabular-nums text-(--dais-primary)")}>
                {summary.simple}{" "}
                <span className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>
                  Simple
                </span>
              </span>
              <span className={cn(daisType.headlineLg, "tabular-nums text-(--dais-primary)")}>
                {summary.twoThirds}{" "}
                <span className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>
                  2/3
                </span>
              </span>
            </div>
          }
          note={
            summary.quorumMet
              ? `Quorum met (${summary.quorum} required)`
              : `Quorum not met (${summary.quorum} required)`
          }
        />
      </section>

      <section className="grid grid-cols-1 items-stretch gap-6 lg:flex-1 lg:grid-cols-12">
        <LiveSessionCard live={data.live} />
        <QuickActions />
      </section>
    </div>
  );
}
