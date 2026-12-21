import { redirect } from "next/navigation";
import { GavelStage } from "@/components/dais/login/GavelStage";
import { GavelThemeToggle } from "@/components/dais/login/GavelThemeToggle";
import { SponsorRail } from "@/components/dais/login/SponsorRail";
import { SystemSummitCard } from "@/components/dais/login/SystemSummitCard";
import { DelegateSignInForm } from "@/components/delegate/DelegateSignInForm";
import { Calendar } from "@/components/icons/Calendar";
import { FileText } from "@/components/icons/FileText";
import { Globe } from "@/components/icons/Globe";
import { daisFallbackSponsors, type DaisSponsor } from "@/content/dais";
import { conference, contactChannels } from "@/content/site";
import { getDelegate } from "@/lib/delegate/session";
import { listPublicSponsors } from "@/lib/public/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const HELP_EMAIL =
  contactChannels.find((channel) => channel.id === "delegate-affairs")?.value ??
  "delegates@meritmun.systemsummit.online";

const FEATURES = [
  { icon: Globe, title: "Your seat", body: "The country you represent and your committee." },
  { icon: Calendar, title: "Your itinerary", body: "All three days, hour by hour." },
  { icon: FileText, title: "Your e-certificate", body: "In your name, ready when the conference closes." },
];

export default async function DelegateLoginPage() {
  const signedIn = await getDelegate().catch(() => null);
  if (signedIn) redirect("/delegate");

  const configured = isSupabaseConfigured();
  const liveSponsors = await listPublicSponsors();
  // Demo mode's sponsors are logo-less placeholders: show the real logos.
  const sponsors: DaisSponsor[] =
    configured && liveSponsors.length
      ? liveSponsors.map(({ name, logoUrl, url }) => ({ name, logoUrl, url }))
      : daisFallbackSponsors;

  return (
    <GavelStage sponsors={<SponsorRail sponsors={sponsors} />} credits={<SystemSummitCard />}>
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
            aria-labelledby="delegate-login-heading"
            className="mx-auto flex w-full max-w-md flex-col gap-6 lg:mx-0"
          >
            <div className="flex flex-col gap-1">
              <h1
                id="delegate-login-heading"
                className="font-gavel text-gavel-headline text-gavel-fg"
              >
                Delegate Sign In
              </h1>
              <p className="text-gavel-body text-pretty text-gavel-fg-muted">
                Enter your 8-character delegate code from your registration email. Registered with
                a delegation? Your head delegate has your code.
              </p>
            </div>
            <DelegateSignInForm demoCode={configured ? null : "ATB2C3MM"} />
          </section>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-gavel-line/50 pt-4">
            <span className="text-gavel-label-sm text-gavel-fg-muted">
              MERITMUN III · Delegate Portal
            </span>
            <a
              href={`mailto:${HELP_EMAIL}?subject=MERITMUNGavel%20Delegate%20ID`}
              className="rounded-xs text-gavel-label-sm text-gavel-fg-muted underline underline-offset-4 transition-colors duration-150 hover:text-gavel-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gavel-primary"
            >
              Lost your ID? Contact Secretariat
            </a>
          </footer>
        </div>

        <div className="relative flex min-h-135 flex-col justify-between gap-10 overflow-hidden rounded-gavel border border-gavel-showcase-line bg-gavel-showcase p-8 text-gavel-showcase-fg">
          <div aria-hidden="true" className="absolute top-0 right-0 h-12 w-16 rounded-bl-gavel bg-gavel-card" />
          <div className="flex flex-col gap-4 pr-12">
            <h2 className="font-gavel text-gavel-display-sm text-balance text-gavel-showcase-title md:text-gavel-display">
              Welcome to MERITMUN III
            </h2>
            <p className="text-gavel-body text-gavel-showcase-muted">
              {conference.datesLabel} · {conference.venue}
            </p>
          </div>
          <ul className="flex flex-col divide-y divide-gavel-showcase-line border-t border-gavel-showcase-line">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-center gap-4 py-5">
                <Icon className="size-6 shrink-0 text-gavel-showcase-title" />
                <div>
                  <p className="text-gavel-title text-gavel-showcase-title">{title}</p>
                  <p className="text-gavel-body text-gavel-showcase-muted">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </GavelStage>
  );
}
