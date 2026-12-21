import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/admin/auth";
import { listDelegates, listDelegations } from "@/lib/admin/data";
import { buildSocialReport } from "@/lib/admin/socials";
import { SocialsClient } from "./SocialsClient";

export const metadata: Metadata = {
  title: "Socials",
  robots: { index: false, follow: false },
};

export default async function SocialsPage() {
  await requireAdminSession();
  const [delegates, delegations] = await Promise.all([listDelegates(), listDelegations()]);
  return <SocialsClient report={buildSocialReport(delegates, delegations)} />;
}
