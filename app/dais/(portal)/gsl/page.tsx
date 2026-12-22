import type { Metadata } from "next";
import { GslClient } from "@/components/dais/gsl/GslClient";
import { NotSeated } from "@/components/dais/NotSeated";
import { SetupNeeded } from "@/components/dais/SetupNeeded";
import { requireDaisSession } from "@/lib/dais/auth";
import { getDaisCommittee } from "@/lib/dais/committee";
import { getGsl } from "@/lib/dais/gsl";

export const metadata: Metadata = { title: "General Speakers' List" };

export default async function DaisGslPage({
  searchParams,
}: {
  searchParams: Promise<{ committee?: string }>;
}) {
  const params = await searchParams;
  const session = await requireDaisSession();
  const committee = await getDaisCommittee(session, params.committee);

  if (!committee) return <NotSeated />;

  let data;
  try {
    data = await getGsl(committee);
  } catch (error) {
    return <SetupNeeded message={error instanceof Error ? error.message : undefined} />;
  }

  return (
    <GslClient
      // A new day's roll starts with a fresh clock and queue.
      key={data.session?.id ?? "none"}
      committeeName={committee.name}
      data={data}
      readOnly={session.readOnly}
    />
  );
}
