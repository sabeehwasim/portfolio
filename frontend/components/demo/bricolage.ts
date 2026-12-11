import { Bricolage_Grotesque } from "next/font/google";

/**
 * Dotwell's typeface (look B). Only the demo layouts import it, so the portfolio pages never download it. Optical
 * sizes tighten the big numbers and headings.
 */
export const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-bricolage",
  display: "swap",
});
