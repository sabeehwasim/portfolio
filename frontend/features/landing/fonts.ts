import { Figtree, Young_Serif } from "next/font/google";

/**
 * Leavenly's typefaces: Young Serif (it has one weight) for headlines and Figtree for everything else. Only the
 * landing demo's layout imports them, so no other page downloads them.
 */
export const youngSerif = Young_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-young-serif",
  display: "swap",
});

export const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
});
