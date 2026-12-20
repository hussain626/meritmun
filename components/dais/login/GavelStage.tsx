"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Laptops see the page as it looks at 70% zoom on a 1280px screen. */
const DESIGN_WIDTH = 1830;
/** Below this the page keeps its normal, stacked phone and tablet layout. */
const FIT_MIN_WIDTH = 1024;

type GavelStageProps = {
  sponsors: ReactNode;
  credits: ReactNode;
  children: ReactNode;
};

/**
 * Sponsors rail | sign-in card | SystemSummit card. Both side columns are
 * 1fr, so the sign-in is always the exact centre. Narrower than the three
 * fit side by side, the rails stack under the card.
 *
 * On laptops and desktops the whole stage is laid out on a 1830px-wide
 * canvas and scaled down with CSS `zoom` to fit the window, width and
 * height, so nothing scrolls. It is hidden until scaled (with a CSS
 * fallback that reveals it anyway) so it never jumps on load.
 */
export function GavelStage({ sponsors, credits, children }: GavelStageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;

    function fit() {
      if (!root || !stage) return;
      if (window.innerWidth < FIT_MIN_WIDTH) {
        root.style.zoom = "";
        root.style.minHeight = "";
      } else {
        let zoom = Math.min(1, window.innerWidth / DESIGN_WIDTH);
        root.style.zoom = String(zoom);
        // offsetHeight is in unzoomed layout px; add the 32px padding top and bottom.
        zoom = Math.min(zoom, window.innerHeight / (stage.offsetHeight + 64));
        root.style.zoom = String(zoom);
        root.style.minHeight = `${window.innerHeight / zoom}px`;
      }
      root.dataset.fitted = "true";
    }

    fit();
    let timer: number | undefined;
    function onResize() {
      window.clearTimeout(timer);
      timer = window.setTimeout(fit, 150);
    }
    window.addEventListener("resize", onResize);
    // Web fonts change the card's height once they arrive.
    void document.fonts?.ready.then(fit);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="@container flex min-h-dvh flex-1 items-center justify-center bg-gavel-bg p-4 font-gavel text-gavel-fg antialiased transition-colors duration-150 md:p-8 lg:animate-gavel-reveal lg:opacity-0 data-fitted:opacity-100"
    >
      <div
        ref={stageRef}
        className="grid w-full grid-cols-1 justify-items-center gap-6 @gavel-rails:grid-cols-[1fr_auto_1fr] @gavel-rails:items-center @gavel-rails:gap-x-(--gavel-gap)"
      >
        <div className="order-2 w-full max-w-290 min-w-0 @gavel-rails:order-none @gavel-rails:h-150 @gavel-rails:w-(--gavel-rail)">
          {sponsors}
        </div>

        <main className="order-first w-full max-w-290 min-w-0 rounded-gavel border border-gavel-line bg-gavel-card p-6 md:p-8 @gavel-rails:order-none @gavel-rails:w-(--gavel-login-width) @gavel-rails:max-w-none">
          {children}
        </main>

        <div className="order-3 w-full max-w-290 min-w-0 @gavel-rails:order-none @gavel-rails:w-(--gavel-rail)">
          {credits}
        </div>
      </div>
    </div>
  );
}
