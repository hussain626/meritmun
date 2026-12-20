import type { Metadata } from "next";
import { CrisisConsole } from "@/components/dais/crisis/CrisisConsole";
import { NotSeated } from "@/components/dais/NotSeated";
import { SetupNeeded } from "@/components/dais/SetupNeeded";
import { requireDaisSession } from "@/lib/dais/auth";
import { getDaisCommittee } from "@/lib/dais/committee";
import { listCrisisUpdates } from "@/lib/dais/crisis";

export const metadata: Metadata = { title: "Crisis Console" };

export default async function DaisCrisisPage({
  searchParams,
}: {
  searchParams: Promise<{ committee?: string }>;
}) {
  const params = await searchParams;
  const session = await requireDaisSession();
  const committee = await getDaisCommittee(session, params.committee);

  if (!committee) return <NotSeated />;

  let crises;
  try {
    crises = await listCrisisUpdates(committee);
  } catch (error) {
    return <SetupNeeded message={error instanceof Error ? error.message : undefined} />;
  }

  return (
    <CrisisConsole
      committeeName={committee.name}
      committeeSlug={session.readOnly ? committee.slug : undefined}
      crises={crises}
    />
  );
}
