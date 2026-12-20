import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { requireDaisSession } from "@/lib/dais/auth";
import "../(portal)/dais.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Crisis Projector",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Windows the dais pops out (the crisis projector): no portal chrome, just
 * the screen the room sees. Same sign-in rule as the portal.
 */
export default async function DaisProjectorLayout({ children }: { children: ReactNode }) {
  await requireDaisSession();
  return (
    <div className={jakarta.variable}>{children}</div>
  );
}
