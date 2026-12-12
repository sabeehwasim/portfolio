import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { SITE } from "@/lib/site";
import "./globals.css";

const schibsted = Schibsted_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-schibsted",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: "Sabeeh Wasim | Full stack web developer",
    template: "%s | Sabeeh Wasim",
  },
  description:
    "Working demo projects: web apps, dashboards and automation tools built with Next.js, React and Python.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The stylesheet scrolls smoothly to in-page anchors; this tells Next.js to jump instead on route changes.
    <html lang="en" data-scroll-behavior="smooth" className={`${schibsted.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-desk font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
