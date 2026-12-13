import { Young_Serif } from "next/font/google";
export { figtree } from "@/components/demo/figtree";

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

