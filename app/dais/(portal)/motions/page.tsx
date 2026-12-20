import type { Metadata } from "next";
import { MotionsClient } from "@/components/dais/motions/MotionsClient";
import { NotSeated } from "@/components/dais/NotSeated";
import { SetupNeeded } from "@/components/dais/SetupNeeded";
import { requireDaisSession } from "@/lib/dais/auth";
import { getDaisCommittee } from "@/lib/dais/committee";
import { getMotions } from "@/lib/dais/motions";

export const metadata: Metadata = { title: "Motions & Caucuses" };

export default async function DaisMotionsPage({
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
    data = await getMotions(committee);
  } catch (error) {
    return <SetupNeeded message={error instanceof Error ? error.message : undefined} />;
  }

  return (
    <MotionsClient
      key={data.session?.id ?? "none"}
      committeeName={committee.name}
      data={data}
      readOnly={session.readOnly}
    />
  );
}
