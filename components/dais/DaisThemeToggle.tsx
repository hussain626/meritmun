"use client";

import { Moon } from "@/components/icons/Moon";
import { Sun } from "@/components/icons/Sun";
import { applyTheme, storeTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { daisFocus } from "./styles";

/**
 * Same behaviour as the site's ThemeToggle (stateless; the glyph follows
 * `[data-theme]` in CSS), styled as the dais design's outlined icon button.
 * Shows the theme it switches TO: a sun in dark mode, a moon in light mode.
 */
export function DaisThemeToggle() {
  function toggle() {
    const next: Theme =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
    storeTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        daisFocus,
        "relative grid size-10 place-items-center rounded-full border border-(--dais-outline-variant)",
        "bg-(--dais-card) text-(--dais-on-surface) transition-colors duration-150 ease-out hover:bg-(--dais-card-hover)",
      )}
    >
      <span className="sr-only [[data-theme=light]_&]:hidden">Switch to light mode</span>
      <span className="sr-only hidden [[data-theme=light]_&]:inline">Switch to dark mode</span>
      <Sun className="size-[18px] [[data-theme=light]_&]:hidden" />
      <Moon className="hidden size-[18px] [[data-theme=light]_&]:block" />
    </button>
  );
}
