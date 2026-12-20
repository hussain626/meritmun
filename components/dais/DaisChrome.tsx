import Link from "next/link";
import type { ReactNode } from "react";
import { contactChannels } from "@/content/site";
import type { DaisSession } from "@/lib/dais/auth";
import { cn } from "@/lib/utils";
import { DaisAccount } from "./DaisAccount";
import { DaisFit } from "./DaisFit";
import { DaisNav } from "./DaisNav";
import { DaisThemeToggle } from "./DaisThemeToggle";
import { daisFocus, daisType } from "./styles";

/**
 * The dais portal frame: top bar (wordmark, nav, theme, account), the page, and a
 * thin footer. From the `lg` breakpoint up DaisFit scales the frame to exactly
 * one window, edge to edge, so a dais laptop never scrolls.
 */
const HELP_EMAIL =
  contactChannels.find((channel) => channel.id === "delegate-affairs")?.value ??
  "delegates@meritmun.systemsummit.online";

type DaisChromeProps = {
  session: DaisSession;
  children: ReactNode;
};

export function DaisChrome({ session, children }: DaisChromeProps) {
  return (
    <DaisFit>
      <header className="w-full shrink-0 border-b border-(--dais-outline-variant)/60 bg-(--dais-surface-low)/60">
        <div className="flex w-full flex-wrap items-center justify-between gap-4 px-6 py-4 md:px-12">
          <Link
            href="/dais"
            className={cn(
              daisType.headlineMd,
              daisFocus,
              "inline-flex items-baseline rounded-[4px] tracking-tight text-(--dais-primary)",
            )}
          >
            <span className="font-bold">MERITMUN</span>
            <span className="font-light">Gavel</span>
          </Link>

          <DaisNav className="order-3 w-full lg:order-2 lg:w-auto" />

          <div className="order-2 flex items-center gap-2 lg:order-3">
            <DaisThemeToggle />
            <DaisAccount session={session} />
          </div>
        </div>
      </header>

      {session.sandbox && (
        <p
          role="note"
          className={cn(
            daisType.labelLg,
            "flex w-full shrink-0 flex-wrap items-center justify-center gap-x-2 gap-y-1 border-b border-(--dais-outline-variant)/60 bg-(--dais-secondary-container) px-6 py-2 text-center text-(--dais-on-secondary-container) md:px-12",
          )}
        >
          <span className="rounded-full bg-(--dais-primary) px-2 py-0.5 text-[12px]/[16px] tracking-wider text-(--dais-on-primary) uppercase">
            Demo
          </span>
          You are signed in as an admin, so this is a sample committee to test with. Nothing you do here
          is saved to real committee data.
        </p>
      )}

      <main className="flex w-full min-h-0 flex-1 flex-col px-6 py-8 md:px-12">
        {children}
      </main>

      <footer className="flex w-full shrink-0 flex-col items-center justify-between gap-2 border-t border-(--dais-outline-variant)/50 px-6 py-6 sm:flex-row md:px-12">
        <span className={cn(daisType.labelSm, "text-(--dais-on-surface-variant)")}>
          MERITMUN III · Dais Portal
        </span>
        <a
          href={`mailto:${HELP_EMAIL}?subject=MERITMUNGavel%20Dais%20Help`}
          className={cn(
            daisType.labelSm,
            daisFocus,
            "text-(--dais-on-surface-variant) underline underline-offset-4 transition-colors duration-150 hover:text-(--dais-primary)",
          )}
        >
          Need help? Contact Secretariat
        </a>
      </footer>
    </DaisFit>
  );
}
