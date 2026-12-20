import { redirect } from "next/navigation";
import { ConsoleShowcase } from "@/components/dais/login/ConsoleShowcase";
import { GavelStage } from "@/components/dais/login/GavelStage";
import { GavelThemeToggle } from "@/components/dais/login/GavelThemeToggle";
import { SignInForm } from "@/components/dais/login/SignInForm";
import { SponsorRail } from "@/components/dais/login/SponsorRail";
import { SystemSummitCard } from "@/components/dais/login/SystemSummitCard";
import { daisFallbackSponsors, type DaisSponsor } from "@/content/dais";
import { contactChannels } from "@/content/site";
import { getDaisSession } from "@/lib/dais/auth";
import { listPublicCommittees, listPublicSponsors } from "@/lib/public/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Only paths inside the portal, never the sign-in page itself. */
function safeDaisNext(value: string | undefined): string {
  if (!value || !value.startsWith("/dais")) return "/dais";
  if (value.startsWith("//") || value.includes("\\")) return "/dais";
  if (value === "/dais/login" || value.startsWith("/dais/login?")) return "/dais";
  return value;
}

const SECRETARIAT_EMAIL =
  contactChannels.find((channel) => channel.id === "delegate-affairs")?.value ??
  "delegates@meritmun.systemsummit.online";

const focusRing =
  "rounded-xs focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gavel-primary";

export default async function DaisLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeDaisNext(params.next);
  const configured = isSupabaseConfigured();

  // Already signed in to the portal: skip the form.
  if (configured && (await getDaisSession())) redirect(nextPath);

  const [liveSponsors, committees] = await Promise.all([
    listPublicSponsors(),
    listPublicCommittees(),
  ]);
  // Demo mode's sponsors are logo-less placeholders: show the real logos.
  const sponsors: DaisSponsor[] = configured && liveSponsors.length
    ? liveSponsors.map(({ name, logoUrl, url }) => ({ name, logoUrl, url }))
    : daisFallbackSponsors;

  return (
    <GavelStage
      sponsors={<SponsorRail sponsors={sponsors} />}
      credits={<SystemSummitCard />}
    >
      <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-2">
        <div className="flex flex-col justify-between gap-8 py-2 md:px-4">
          <header className="flex items-center justify-between">
            <span className="inline-flex items-baseline text-gavel-headline-sm tracking-tight text-gavel-primary">
              <span className="font-bold">MERITMUN</span>
              <span className="font-light">Gavel</span>
            </span>
            <GavelThemeToggle />
          </header>

          <section
            aria-labelledby="dais-login-heading"
            className="mx-auto flex w-full max-w-md flex-col gap-6 lg:mx-0"
          >
            <div className="flex flex-col gap-1">
              <h1
                id="dais-login-heading"
                className="font-gavel text-gavel-headline text-gavel-fg"
              >
                Dais Sign In
              </h1>
              <p className="text-gavel-body text-pretty text-gavel-fg-muted">
                Thank you for coming to MERITMUN III. Enter your
                Secretariat-issued credentials to access your committee room.
              </p>
            </div>
            <SignInForm
              configured={configured}
              nextPath={nextPath}
              reason={params.reason}
              helpEmail={SECRETARIAT_EMAIL}
            />
          </section>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-gavel-line/50 pt-4">
            <span className="text-gavel-label-sm text-gavel-fg-muted">
              MERITMUN III · Dais Portal
            </span>
            <a
              href={`mailto:${SECRETARIAT_EMAIL}?subject=MERITMUNGavel%20Dais%20Access`}
              className={`${focusRing} text-gavel-label-sm text-gavel-fg-muted underline underline-offset-4 transition-colors duration-150 hover:text-gavel-primary`}
            >
              Need help? Contact Secretariat
            </a>
          </footer>
        </div>

        <ConsoleShowcase committees={committees} />
      </div>
    </GavelStage>
  );
}
