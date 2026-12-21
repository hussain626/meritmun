"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Below this the portal keeps its normal, stacked (scrolling) layout. */
const FIT_MIN_WIDTH = 1024;

/** Pages that must fit one screen. List pages (roll call, …) scroll instead. */
const FIT_PATHS = new Set(["/dais", "/dais/crisis", "/dais/gsl", "/dais/motions", "/delegate"]);

/**
 * The dashboard's height at full size decides the portal's scale. It is
 * measured whenever the dashboard is shown and remembered for the session;
 * this estimate covers a list page opened before the dashboard.
 */
const DASHBOARD_HEIGHT_ESTIMATE = 950; // measured at 1366 px wide
const DASHBOARD_HEIGHT_KEY = "meritmun-dais-dashboard-height";

function rememberDashboardHeight(px: number) {
  try {
    window.sessionStorage.setItem(DASHBOARD_HEIGHT_KEY, String(Math.round(px)));
  } catch {
    // Storage off: list pages fall back to the estimate.
  }
}

function dashboardHeight(): number {
  try {
    const stored = Number(window.sessionStorage.getItem(DASHBOARD_HEIGHT_KEY));
    if (Number.isFinite(stored) && stored > 0) return stored;
  } catch {
    // ignore
  }
  return DASHBOARD_HEIGHT_ESTIMATE;
}

/**
 * The portal frame on laptops and desktops: the page keeps the design's full
 * spacing and is scaled down with CSS `zoom` until it fits the window height,
 * so nothing scrolls (the same approach as the dais sign-in's GavelStage).
 * Scaling down also widens the layout, so the page always runs edge to edge.
 * It is hidden until fitted, with a CSS fallback that reveals it anyway.
 *
 * Pages outside FIT_PATHS keep the same full-width frame and the dashboard's
 * scale, but scroll.
 */
export function DaisFit({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const fits = FIT_PATHS.has(pathname);
  const crisis = pathname.startsWith("/dais/crisis");

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    function fit() {
      if (!root) return;
      root.style.zoom = "";
      root.style.height = "";
      root.style.minHeight = "";
      if (window.innerWidth >= FIT_MIN_WIDTH) {
        if (fits) {
          // Natural height at full size, with the flexible row at its content size.
          const natural = root.scrollHeight;
          if (pathname === "/dais") rememberDashboardHeight(natural);
          // Other one-screen pages never sit larger than the dashboard. The delegate
          // portal is a single page of its own, so it takes all the room it can.
          const ownScale = pathname === "/dais" || pathname === "/delegate";
          const zoom = Math.min(
            1,
            window.innerHeight / natural,
            ownScale ? 1 : window.innerHeight / dashboardHeight(),
          );
          root.style.zoom = String(zoom);
          root.style.height = `${window.innerHeight / zoom}px`;
        } else {
          // Scrolling pages use the dashboard's scale, so moving between
          // pages never feels like zooming in or out.
          const zoom = Math.min(1, window.innerHeight / dashboardHeight());
          root.style.zoom = String(zoom);
          root.style.minHeight = `${window.innerHeight / zoom}px`;
        }
      }
      root.dataset.fitted = "true";
    }

    fit();
    let timer: number | undefined;
    function onResize() {
      window.clearTimeout(timer);
      timer = window.setTimeout(fit, 120);
    }
    window.addEventListener("resize", onResize);
    // Web fonts change the page's height once they arrive.
    void document.fonts?.ready.then(fit);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [fits, pathname]);

  return (
    <div
      ref={rootRef}
      data-dais-root
      data-crisis={crisis ? "" : undefined}
      className={cn(
        "relative isolate flex min-h-dvh flex-1 flex-col antialiased",
        "lg:animate-gavel-reveal lg:opacity-0 data-fitted:opacity-100",
        fits && "lg:min-h-0 lg:flex-none lg:overflow-hidden",
      )}
    >
      {/* Faint UN emblem watermark, top-left corner to the centre. Drawn as a
          mask so it takes a theme tint (no colour), like the sign-in star. */}
      <div
        aria-hidden="true"
        className={cn(
          "dais-emblem pointer-events-none absolute top-0 left-0 -z-10 w-1/2 bg-(--dais-emblem) [mask:url(/dais/un-emblem.png)_left_top/contain_no-repeat]",
          fits ? "h-1/2" : "h-[50dvh]",
        )}
      />
      {children}
    </div>
  );
}
