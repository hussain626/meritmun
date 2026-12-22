import type { Metadata } from "next";
import { RollCallClient } from "@/components/dais/roll-call/RollCallClient";
import { NotSeated } from "@/components/dais/NotSeated";
import { SetupNeeded } from "@/components/dais/SetupNeeded";
import { requireDaisSession } from "@/lib/dais/auth";
import { getDaisCommittee } from "@/lib/dais/committee";
import { getRollCall } from "@/lib/dais/roll-call";

export const metadata: Metadata = { title: "Roll Call" };

export default async function DaisRollCallPage({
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
    data = await getRollCall(committee);
  } catch (error) {
    return <SetupNeeded message={error instanceof Error ? error.message : undefined} />;
  }

  return (
    <RollCallClient
      committeeName={committee.name}
      data={data}
      readOnly={session.readOnly}
    />
  );
}
