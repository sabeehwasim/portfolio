import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BookState } from "@/features/booking/actions";
import { DetailsForm } from "@/features/booking/components/DetailsForm";
import { FeedbackProvider } from "@/features/booking/components/Feedback";
import { DEMO_DETAILS_NOTE, TAKEN_MESSAGE } from "@/features/booking/copy";

const { router } = vi.hoisted(() => ({ router: { replace: vi.fn(), refresh: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/booking/actions", () => ({ bookAction: vi.fn() }));

const SLOT = { serviceId: 1, who: "any" as const, startsAt: "2026-12-16T15:00:00.000Z" };

const form = (action: (previous: BookState, data: FormData) => Promise<BookState>) =>
  render(
    <FeedbackProvider>
      <DetailsForm action={action} slot={SLOT} />
    </FeedbackProvider>,
  );

afterEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
});

async function fillIn() {
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", { name: "Name" }), "Ada Ashby");
  await user.type(screen.getByRole("textbox", { name: "Email" }), "ada@example.com");
  await user.type(screen.getByRole("textbox", { name: /Phone/ }), "555 0100");
  await user.click(screen.getByRole("button", { name: "Confirm booking" }));
}

describe("the details form", () => {
  it("says it is a demo and sends the chosen time with the details", async () => {
    const action = vi.fn(async (): Promise<BookState> => ({ status: "busy" }));
    form(action);
    expect(screen.getByText(DEMO_DETAILS_NOTE)).toBeInTheDocument();
    await fillIn();
    await waitFor(() => expect(action).toHaveBeenCalled());
    const sent = action.mock.calls[0] as unknown as [BookState, FormData];
    expect(Object.fromEntries(sent[1])).toMatchObject({ ...SLOT, serviceId: "1", name: "Ada Ashby" });
  });

  it("keeps the typed details when the time was taken meanwhile, and goes back to the times", async () => {
    const values = { name: "Ada Ashby", email: "ada@example.com", phone: "555 0100", note: "" };
    form(async () => ({ status: "taken", message: TAKEN_MESSAGE, values }));
    await fillIn();
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(JSON.parse(sessionStorage.getItem("fernlow-details") ?? "{}")).toEqual(values);
  });

  it("fills in details kept from an earlier try", () => {
    sessionStorage.setItem("fernlow-details", JSON.stringify({ name: "Ada Ashby", email: "ada@example.com", phone: "", note: "Short please" }));
    form(async () => ({ status: "busy" }));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Ada Ashby");
    expect(screen.getByRole("textbox", { name: /Note/ })).toHaveValue("Short please");
  });

  it("shows a refused field's message under it and keeps what was typed", async () => {
    const values = { name: "Ada Ashby", email: "ada@", phone: "", note: "" };
    form(async () => ({ status: "invalid", message: "Enter a valid email address.", field: "email", values }));
    await fillIn();
    const email = await screen.findByRole("textbox", { name: "Email" });
    await waitFor(() => expect(email).toHaveAttribute("aria-invalid", "true"));
    expect(email).toHaveAccessibleDescription("Enter a valid email address.");
    expect(email).toHaveValue("ada@");
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Ada Ashby");
  });
});
