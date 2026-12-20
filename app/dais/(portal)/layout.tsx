import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { DaisChrome } from "@/components/dais/DaisChrome";
import { requireDaisSession } from "@/lib/dais/auth";
import "./dais.css";

// The dais portal uses one face, scoped to the portal (fonts are per component).
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dais",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

// Every portal page needs a dais session (CD, ACD, or admin/EB read-only);
// anyone else goes to /dais/login. The proxy redirects signed-out visitors
// first; this also turns away signed-in accounts without a dais role.
export default async function DaisPortalLayout({ children }: { children: ReactNode }) {
  const session = await requireDaisSession();

  return (
    <div className={`${jakarta.variable} flex flex-1 flex-col`}>
      <DaisChrome session={session}>{children}</DaisChrome>
    </div>
  );
}
