import type { Metadata } from "next";
import { NotSeated } from "@/components/dais/NotSeated";
import { SetupNeeded } from "@/components/dais/SetupNeeded";
import { VotingClient } from "@/components/dais/voting/VotingClient";
import { requireDaisSession } from "@/lib/dais/auth";
import { getDaisCommittee } from "@/lib/dais/committee";
import { getVoting } from "@/lib/dais/voting";

export const metadata: Metadata = { title: "Committee Voting" };

export default async function DaisVotingPage({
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
    data = await getVoting(committee);
  } catch (error) {
    return <SetupNeeded message={error instanceof Error ? error.message : undefined} />;
  }

  return (
    <VotingClient
      key={data.session?.id ?? "none"}
      committeeName={committee.name}
      data={data}
      readOnly={session.readOnly}
    />
  );
}
