import Link from "next/link";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

export default function NotFound() {
  // The root 404 renders inside the root layout only (for unknown URLs and for notFound()),
  // so it brings the site's nav and footer itself.
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-24 sm:px-8">
        <h1 className="text-3xl font-extrabold tracking-tight">Page not found</h1>
        <p className="mt-3 text-muted">This page doesn&apos;t exist, or it isn&apos;t public yet.</p>
        <Link href="/" className="mt-6 inline-block font-bold text-action underline underline-offset-4">
          Back to the portfolio
        </Link>
      </main>
      <Footer />
    </>
  );
}
