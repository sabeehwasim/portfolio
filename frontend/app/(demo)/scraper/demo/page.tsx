import { ScraperDemo } from "@/features/scraper/components/ScraperDemo";

export default function ScraperDemoPage() {
  return (
    <>
      <div className="max-w-2xl">
        <h1 className="text-[2rem] leading-tight font-extrabold tracking-tight text-balance sm:text-[2.4rem]">
          Collect books from Books to Scrape
        </h1>
        <p className="mt-3 text-pretty text-muted">
          A practice bookshop made for learning web scraping. Pick what to collect, then watch it come in.
        </p>
      </div>
      <ScraperDemo />
    </>
  );
}
