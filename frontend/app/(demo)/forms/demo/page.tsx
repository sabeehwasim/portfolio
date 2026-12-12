import { notFound } from "next/navigation";
import { ReturnsForm } from "@/features/forms/components/ReturnsForm";
import { TestModeBanner } from "@/features/forms/components/TestModeBanner";
import { formsMode } from "@/features/forms/config";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

/**
 * Dotwell's returns form. Not found in production while the project is hidden; until a real sheet and chat are
 * connected, a banner says the form is in test mode.
 */
export default function FormsDemoPage() {
  if (!findProject("forms", deploymentEnv())) notFound();
  const testMode = formsMode().mode === "test";
  return (
    <div className="max-w-[66rem]">
      {testMode && <TestModeBanner />}
      <h1 className={`${testMode ? "mt-7" : ""} text-[28px] leading-tight font-extrabold tracking-[-0.02em]`}>
        Start a return
      </h1>
      <p className="mt-2 max-w-[62ch] text-dw-muted">
        Tell us what you&apos;re sending back. Your request goes straight into our returns sheet as a new row, and our
        team chat gets a message.
      </p>
      <div className="mt-6">
        <ReturnsForm />
      </div>
    </div>
  );
}
