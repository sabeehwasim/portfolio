import { TopBarFrame } from "./TopBar";

/** Placeholders in the final layout, so nothing shifts while the copy loads (the database may be waking up). */

const block = "animate-pulse rounded-xl bg-fl-line/60 motion-reduce:animate-none";

export function TopBarSkeleton() {
  return <TopBarFrame />;
}

export function BookSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="mx-auto max-w-[960px]">
      <div className={`h-9 w-72 ${block}`} />
      <div className={`mt-5 h-8 w-full max-w-md ${block}`} />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className={`h-[420px] ${block}`} />
        <div className={`hidden h-48 lg:block ${block}`} />
      </div>
    </div>
  );
}

export function BookingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="mx-auto max-w-[720px]">
      <div className={`h-9 w-64 ${block}`} />
      <div className={`mt-6 h-[340px] ${block}`} />
    </div>
  );
}

export function CalendarSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-5">
      <div className={`h-12 w-80 ${block}`} />
      <div className={`h-16 ${block}`} />
      <div className={`h-[560px] ${block}`} />
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-4">
      <div className={`h-8 w-48 ${block}`} />
      <div className={`h-[420px] ${block}`} />
    </div>
  );
}

export function EmailsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className={`h-9 w-56 ${block}`} />
      <div className={`mt-3 h-5 w-full max-w-lg ${block}`} />
      <div className="mt-6 grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className={`h-[420px] ${block}`} />
        <div className={`hidden h-[560px] lg:block ${block}`} />
      </div>
    </div>
  );
}
