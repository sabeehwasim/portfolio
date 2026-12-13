import { Figtree } from "next/font/google";

/**
 * Figtree, the typeface of two demos: Leavenly's body text and all of Fernlow. Only those demos' layouts import it,
 * so the portfolio pages never download it.
 */
export const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
});
