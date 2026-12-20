import { Source_Code_Pro } from "next/font/google";

/** The crisis HUD's monospace face (status lines, severities, times). */
export const crisisMono = Source_Code_Pro({
  variable: "--font-crisis-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

/** Use with cn(): the HUD's 12/18 mono line. */
export const crisisMonoSm = "font-(family-name:--font-crisis-mono) text-[12px]/[18px]";
