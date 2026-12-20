import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CrisisProjector } from "@/components/dais/crisis/CrisisProjector";
import { requireDaisSession } from "@/lib/dais/auth";
import { getDaisCommittee } from "@/lib/dais/committee";
import { getCrisisUpdate } from "@/lib/dais/crisis";

export const metadata: Metadata = { title: "Crisis Projector", robots: { index: false, follow: false } };

export default async function CrisisProjectorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ committee?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const session = await requireDaisSession();
  const committee = await getDaisCommittee(session, query.committee);
  if (!committee) notFound();

  const crisis = await getCrisisUpdate(id, committee);
  if (!crisis) notFound();

  return <CrisisProjector crisis={crisis} committeeName={committee.name} />;
}
