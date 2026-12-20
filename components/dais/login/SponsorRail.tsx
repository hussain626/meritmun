"use client";

import { useEffect, useRef } from "react";
import type { DaisSponsor } from "@/content/dais";

/** About 8px a second, and never faster than one pass in 18 seconds. */
const DRIFT_PX_PER_SECOND = 8;
const MIN_DRIFT_SECONDS = 18;

type SponsorRailProps = {
  sponsors: DaisSponsor[];
};

/**
 * The sponsor logos drift slowly up, then back down (left and right once the
 * rail becomes a strip under the sign-in), and stop while hovered or focused.
 * They only move as far as the list overflows; a short list stays still.
 */
export function SponsorRail({ sponsors }: SponsorRailProps) {
  const trackRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const viewport = track?.parentElement;
    if (!track || !viewport) return;

    function measure() {
      if (!track || !viewport) return;
      const isRow = getComputedStyle(track).flexDirection === "row";
      const drift = Math.max(
        0,
        isRow
          ? track.scrollWidth - viewport.clientWidth
          : track.scrollHeight - viewport.clientHeight,
      );
      track.style.setProperty("--gavel-drift", `${drift}px`);
      track.style.setProperty(
        "--gavel-drift-duration",
        `${Math.max(MIN_DRIFT_SECONDS, drift / DRIFT_PX_PER_SECOND)}s`,
      );
      track.style.animationPlayState = drift > 0 ? "" : "paused";
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  return (
    <aside
      aria-labelledby="dais-sponsors-heading"
      className="group flex h-full flex-col overflow-hidden rounded-gavel border border-gavel-line bg-gavel-card pt-6"
    >
      <span
        id="dais-sponsors-heading"
        className="text-center text-gavel-label-sm uppercase tracking-widest text-gavel-fg-muted"
      >
        Sponsors
      </span>

      <div className="gavel-fade-x relative flex-1 overflow-hidden motion-reduce:overflow-auto @gavel-rails:gavel-fade-y">
        <ul
          ref={trackRef}
          className="m-0 flex w-max list-none flex-row items-center gap-18 px-12 pt-2 pb-4 will-change-transform animate-gavel-drift-x group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] motion-reduce:animate-none @gavel-rails:w-auto @gavel-rails:flex-col @gavel-rails:px-0 @gavel-rails:py-12 @gavel-rails:animate-gavel-drift-y"
        >
          {sponsors.map((sponsor) => (
            <li key={sponsor.name}>
              <SponsorLogo sponsor={sponsor} />
            </li>
          ))}
        </ul>
      </div>

      <span className="hidden border-t border-gavel-line/50 px-4 py-4 text-center text-gavel-label-sm text-gavel-fg-muted @gavel-rails:block">
        With thanks to our partners
      </span>
    </aside>
  );
}

const logoBox =
  "grid min-h-23 w-40 place-items-center opacity-85 transition-[opacity,transform] duration-150 ease-out hover:scale-105 hover:opacity-100";

function SponsorLogo({ sponsor }: { sponsor: DaisSponsor }) {
  // A sponsor saved without a logo shows its name: an empty src would make
  // the browser fetch the page again.
  const image = sponsor.logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- sponsor logos come from varying storage hosts
    <img
      src={sponsor.logoUrl}
      alt={sponsor.url ? "" : sponsor.name}
      className="block max-h-23 max-w-37.5 object-contain [filter:var(--gavel-logo-filter)]"
    />
  ) : (
    <span className="text-center text-gavel-label-sm uppercase tracking-widest text-gavel-fg">
      {sponsor.name}
    </span>
  );

  if (!sponsor.url) return <div className={logoBox}>{image}</div>;

  return (
    <a
      href={sponsor.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={sponsor.name}
      className={`${logoBox} rounded-sm focus-visible:scale-105 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gavel-primary`}
    >
      {image}
    </a>
  );
}
