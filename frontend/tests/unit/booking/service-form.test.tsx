import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/features/booking/copies";
import { FeedbackProvider, FeedbackRegion } from "@/features/booking/components/Feedback";
import { ServiceForm } from "@/features/booking/components/ServiceForm";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/booking/actions", () => ({ saveServiceAction: vi.fn() }));

const STYLISTS = [
  { id: 1, name: "Maya Okafor", active: true },
  { id: 2, name: "Leo Brandt", active: false },
];
const SERVICE = {
  id: 1,
  name: "Cut and finish",
  category: "Cuts",
  description: "",
  durationMinutes: 60,
  priceCents: 6800,
  hidden: false,
  staffIds: [1],
};

const form = (action: (previous: ActionResult | null, data: FormData) => Promise<ActionResult>, service = SERVICE) =>
  render(
    <FeedbackProvider>
      <ServiceForm service={service} stylists={STYLISTS} action={action} />
      <FeedbackRegion />
    </FeedbackProvider>,
  );

afterEach(() => vi.clearAllMocks());

describe("the service form", () => {
  it("shows the server's message under the field it names, keeping what was typed", async () => {
    const message = "There's already a service called Beard trim.";
    const action = vi.fn(async (): Promise<ActionResult> => ({ status: "invalid", message, field: "name" }));
    form(action);
    const user = userEvent.setup();
    const name = screen.getByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "beard trim");
    await user.click(screen.getByRole("button", { name: "Save service" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Name" })).toHaveAccessibleDescription(message));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("beard trim");
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveAttribute("aria-invalid", "true");
    expect(Object.fromEntries((action.mock.calls[0] as unknown as [null, FormData])[1])).toMatchObject({
      id: "1",
      category: "Cuts",
      durationMinutes: "60",
      priceDollars: "68",
      staffId: "1",
    });
  });

  it("goes back to the services list after a save, and says so", async () => {
    form(async () => ({ status: "ok", message: "Saved Cut and finish." }));
    await userEvent.setup().click(screen.getByRole("button", { name: "Save service" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/booking/demo/settings"));
    expect(screen.getByRole("status")).toHaveTextContent("Saved Cut and finish.");
  });

  it("starts empty for a new service, and marks stylists who are inactive", () => {
    form(async () => ({ status: "busy" }), null as never);
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Add service" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Leo Brandt (inactive)" })).not.toBeChecked();
  });
});
