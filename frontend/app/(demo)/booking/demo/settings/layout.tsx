import { Suspense } from "react";
import { ResetButton } from "@/features/booking/components/ResetButton";
import { RulesPanel } from "@/features/booking/components/RulesPanel";
import { SettingsTabs, TabsFrame } from "@/features/booking/components/SettingsTabs";

/** The Admin view: its header with "Reset demo data", the three tabs, the page, and the booking rules. */
export default function SettingsLayout({ children }: LayoutProps<"/booking/demo/settings">) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-semibold text-fl-fern">Admin</p>
          <h1 className="mt-1 text-[30px] leading-tight font-extrabold tracking-[-0.02em] sm:text-[32px]">Settings</h1>
          <p className="mt-1 text-fl-muted">Changes take effect at once: the booking pages read the same data.</p>
        </div>
        <ResetButton />
      </header>
      <Suspense fallback={<TabsFrame />}>
        <SettingsTabs />
      </Suspense>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">{children}</div>
        <RulesPanel />
      </div>
    </div>
  );
}
