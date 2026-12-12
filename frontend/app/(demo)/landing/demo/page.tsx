import { Details } from "@/features/landing/components/Details";
import { Faq } from "@/features/landing/components/Faq";
import { Hero } from "@/features/landing/components/Hero";
import { HowItWorks } from "@/features/landing/components/HowItWorks";
import { Price } from "@/features/landing/components/Price";
import { SiteFooter } from "@/features/landing/components/SiteFooter";
import { SiteHeader } from "@/features/landing/components/SiteHeader";
import { Waitlist } from "@/features/landing/components/Waitlist";

export default function LandingDemoPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <HowItWorks />
        <Details />
        <Price />
        <Faq />
        <Waitlist />
      </main>
      <SiteFooter />
    </>
  );
}
