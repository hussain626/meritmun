/**
 * Copy for the dais sign-in page (/dais/login).
 */

export type DaisNote = {
  quote: string;
  author: string;
  role: string;
};

/** The notes the showcase panel steps through with its arrows. */
export const daisNotes: DaisNote[] = [
  {
    quote: "“The floor is now open for credentials. Enter your details to second the motion.”",
    author: "MERITMUN III Executive Board",
    role: "Dais & Committee Operations",
  },
  {
    quote: "Record motions, manage speakers’ lists, and track resolution votes from a single Dais console.",
    author: "MERITMUNGavel",
    role: "Live Committee Session Tools",
  },
  {
    quote: "Seats are allotted on merit across every committee and 40+ participating institutions.",
    author: "Committee Allocations",
    role: "Allotments & Secretariat",
  },
];

export type DaisSponsor = {
  name: string;
  logoUrl: string;
  url: string;
};

/**
 * Shown on the sign-in rail until sponsors are added on /admin/sponsors.
 * The logos are cream on transparent (public/sponsors/).
 */
export const daisFallbackSponsors: DaisSponsor[] = [
  { name: "Wasim Badami by Hemani", logoUrl: "/sponsors/wasim-badami.png", url: "" },
  { name: "Nayani Group of Companies", logoUrl: "/sponsors/ngc.png", url: "" },
  { name: "Rose Polymer Company Limited", logoUrl: "/sponsors/rose-polymer.png", url: "" },
  { name: "SystemSummit", logoUrl: "/sponsors/systemsummit.png", url: "https://systemsummit.online" },
];

export const SYSTEM_SUMMIT_URL = "https://systemsummit.online";
