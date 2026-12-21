import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Source_Code_Pro } from "next/font/google";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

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
  title: "MERITMUNGavel for Delegates",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function DelegateLayout({ children }: { children: ReactNode }) {
  return (
    <div className={cn(jakarta.variable, sourceCode.variable, "flex flex-1 flex-col")}>
      {children}
    </div>
  );
}
