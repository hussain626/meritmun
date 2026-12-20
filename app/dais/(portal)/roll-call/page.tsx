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
  searchParams: Promise<{ session?: string; committee?: string }>;
}) {
  const params = await searchParams;
  const session = await requireDaisSession();
  const committee = await getDaisCommittee(session, params.committee);

  if (!committee) return <NotSeated />;

  let data;
  try {
    data = await getRollCall(committee, params.session);
  } catch (error) {
    return <SetupNeeded message={error instanceof Error ? error.message : undefined} />;
  }
  const s = data.session;

  return (
    <RollCallClient
      // A different session starts with a clean slate of unsaved edits.
      key={s?.id ?? "none"}
      committeeName={committee.name}
      committeeSlug={session.readOnly ? committee.slug : undefined}
      data={data}
      readOnly={session.readOnly}
    />
  );
}
