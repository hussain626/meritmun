"use client";

import { Moon } from "@/components/icons/Moon";
import { Sun } from "@/components/icons/Sun";
import { applyTheme, storeTheme, type Theme } from "@/lib/theme";

/**
 * Same behaviour as the site's ThemeToggle (stateless; the glyph follows
 * `[data-theme]` in CSS), styled as the dais design's outlined icon button.
 * Shows the theme it switches to: a sun in dark mode, a moon in light mode.
 */
export function GavelThemeToggle() {
  function handleToggle() {
    const next: Theme =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
    storeTheme(next);
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      className="grid size-10 place-items-center rounded-full border border-gavel-line bg-gavel-field text-gavel-fg transition-colors duration-150 ease-out hover:bg-gavel-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gavel-primary"
    >
      <span className="sr-only [[data-theme=light]_&]:hidden">Switch to light mode</span>
      <span className="sr-only hidden [[data-theme=light]_&]:inline">Switch to dark mode</span>
      <Sun className="size-4.5 [[data-theme=light]_&]:hidden" />
      <Moon className="hidden size-4.5 [[data-theme=light]_&]:block" />
    </button>
  );
}
