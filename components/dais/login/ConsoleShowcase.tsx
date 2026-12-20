import { NotesCarousel } from "@/components/dais/login/NotesCarousel";
import { conference } from "@/content/site";
import { heroStats } from "@/content/stats";
import type { Committee } from "@/lib/types";

const VISIBLE_CHIPS = 3;

type ConsoleShowcaseProps = {
  committees: Committee[];
};

/**
 * The right half of the sign-in card: the dark "Dais Console" panel with the
 * notes carousel, and the conference card that overlaps its bottom edge.
 * Committee figures are the live published committees.
 */
export function ConsoleShowcase({ committees }: ConsoleShowcaseProps) {
  const seats = committees.reduce((total, committee) => total + committee.seats, 0);
  const hidden = committees.length - VISIBLE_CHIPS;
  const institutions = heroStats.find((stat) => stat.id === "institutions");
  const summary = committees.length
    ? `${committees.length} committees and ${seats} seats at Meritorious College, PECHS Campus.`
    : "Committees at Meritorious College, PECHS Campus.";

  return (
    <div className="relative flex flex-col justify-between">
      <div className="relative flex min-h-135 flex-col justify-between overflow-hidden rounded-gavel border border-gavel-showcase-line bg-gavel-showcase p-8 pb-28 text-gavel-showcase-fg">
        {/* The stepped notch in the top-right corner. */}
        <div aria-hidden="true" className="absolute top-0 right-0 h-12 w-16 rounded-bl-gavel bg-gavel-card" />

        <svg
          aria-hidden="true"
          viewBox="0 0 200 200"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
          className="pointer-events-none absolute -right-6 -bottom-8 size-56 text-gavel-showcase-art"
        >
          <polygon points="100,8 112,72 165,35 128,88 192,100 128,112 165,165 112,128 100,192 88,128 35,165 72,112 8,100 72,88 35,35 88,72" />
          <circle cx="100" cy="100" r="18" />
        </svg>

        <div className="relative z-10 flex flex-col gap-6 pr-12">
          <span className="text-gavel-label-sm uppercase tracking-widest text-gavel-showcase-muted">
            MERITMUN III · Dais Console
          </span>
          <h2 className="font-gavel text-gavel-display-sm text-balance text-gavel-showcase-title md:text-gavel-display">
            Thank you for Selecting MERITMUN
          </h2>
          <NotesCarousel />
        </div>
      </div>

      <aside
        aria-label="MERITMUN III conference overview"
        className="relative z-20 -mt-20 ml-auto w-full overflow-hidden rounded-gavel border border-gavel-line bg-gavel-event p-6 sm:w-7/8"
      >
        <div aria-hidden="true" className="absolute top-0 right-0 hidden h-8 w-10 rounded-bl-gavel bg-gavel-showcase sm:block" />
        <div className="flex flex-col gap-2 pr-8">
          <h3 className="font-gavel text-gavel-title text-balance text-gavel-fg">
            {conference.datesLabel.replace(" and ", " & ")} · {conference.city}
          </h3>
          <p className="text-gavel-body text-pretty text-gavel-fg-muted">
            {summary} Manage rosters, speakers’ lists, and votes.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1">
              {committees.slice(0, VISIBLE_CHIPS).map((committee) => (
                <span
                  key={committee.slug}
                  className="rounded-full bg-gavel-chip px-2 py-1 text-gavel-label-sm text-gavel-chip-fg"
                >
                  {committee.abbr}
                </span>
              ))}
              {hidden > 0 ? (
                <span className="rounded-full bg-gavel-chip-quiet px-2 py-1 text-gavel-label-sm text-gavel-chip-quiet-fg">
                  +{hidden}
                </span>
              ) : null}
            </div>
            {institutions ? (
              <span className="font-gavel-mono text-gavel-mono text-gavel-fg-muted">
                {institutions.value}
                {institutions.suffix ?? ""} Institutions
              </span>
            ) : null}
          </div>
        </div>
      </aside>
    </div>
  );
}
