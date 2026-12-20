import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Source_Code_Pro } from "next/font/google";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// The dais sign-in uses its own faces, scoped to this page (fonts are per component).
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const sourceCode = Source_Code_Pro({
  variable: "--font-source-code",
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dais sign in",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function DaisLoginLayout({ children }: { children: ReactNode }) {
  return (
    <div className={cn(jakarta.variable, sourceCode.variable, "flex flex-1 flex-col")}>
      {children}
    </div>
  );
}
