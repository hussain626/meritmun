import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/admin/auth";
import { listDelegates, listDelegations } from "@/lib/admin/data";
import { buildReferenceReport } from "@/lib/admin/references";
import { ReferencesClient } from "./ReferencesClient";

export const metadata: Metadata = {
  title: "References",
  robots: { index: false, follow: false },
};

export default async function ReferencesPage() {
  await requireAdminSession(["admin", "eb"]);
  const [delegates, delegations] = await Promise.all([listDelegates(), listDelegations()]);
  return <ReferencesClient report={buildReferenceReport(delegates, delegations)} />;
}
