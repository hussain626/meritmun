import Link from "next/link";
import type { ReactNode } from "react";
import "@/app/dais/(portal)/dais.css";
import { DaisFit } from "@/components/dais/DaisFit";
import { DaisThemeToggle } from "@/components/dais/DaisThemeToggle";
import { daisFocus, daisType } from "@/components/dais/styles";
import { Logout } from "@/components/icons/Logout";
import { contactChannels } from "@/content/site";
import { signOutDelegate } from "@/lib/delegate/actions";
import { requireDelegate } from "@/lib/delegate/session";
import { cn } from "@/lib/utils";

const HELP_EMAIL =
  contactChannels.find((channel) => channel.id === "delegate-affairs")?.value ??
  "delegates@meritmun.systemsummit.online";

/** The dais portal's frame: one screen on laptops, stacked and scrolling on phones. */
export default async function DelegatePortalLayout({ children }: { children: ReactNode }) {
  await requireDelegate();

  return (
    <DaisFit>
      <header className="w-full shrink-0 border-b border-(--dais-outline-variant)/60 bg-(--dais-surface-low)/60">
        <div className="flex w-full items-center justify-between gap-4 px-5 py-4 md:px-12">
          <Link
            href="/delegate"
            className={cn(
              daisType.headlineMd,
              daisFocus,
              "inline-flex items-baseline rounded-[4px] tracking-tight text-(--dais-primary)",
            )}
          >
            <span className="font-bold">MERITMUN</span>
            <span className="font-light">Gavel</span>
            <span
              className={cn(
                daisType.labelLg,
                "ml-2 hidden text-(--dais-on-surface-variant) sm:inline",
              )}
            >
              for Delegates
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <DaisThemeToggle />
            <form action={signOutDelegate}>
              <button
                type="submit"
                className={cn(
                  daisType.labelLg,
                  daisFocus,
                  "inline-flex h-10 items-center gap-2 rounded-full border border-(--dais-outline-variant) bg-(--dais-card) px-4 whitespace-nowrap max-sm:w-10 max-sm:justify-center max-sm:px-0 transition-colors duration-150 ease-out hover:bg-(--dais-card-hover)",
                )}
              >
                <Logout className="size-[18px]" />
                <span className="max-sm:sr-only">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="flex min-h-0 w-full flex-1 flex-col px-5 py-6 md:px-12">
        {children}
      </main>

      <footer
        className={cn(
          daisType.labelSm,
          "shrink-0 border-t border-(--dais-outline-variant)/50 text-(--dais-on-surface-variant)",
        )}
      >
        <div className="flex w-full flex-wrap justify-between gap-2 px-5 py-5 md:px-12">
          <span>MERITMUN III · Delegate Portal</span>
          <a
            href={`mailto:${HELP_EMAIL}?subject=MERITMUNGavel%20Delegate%20Help`}
            className={cn(daisFocus, "underline underline-offset-4 hover:text-(--dais-primary)")}
          >
            Need help? Contact Secretariat
          </a>
        </div>
      </footer>
    </DaisFit>
  );
}
