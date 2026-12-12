import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WaitlistState } from "@/features/landing/actions";
import { WaitlistForm } from "@/features/landing/components/WaitlistForm";

const { joinWaitlist } = vi.hoisted(() => ({ joinWaitlist: vi.fn() }));
vi.mock("@/features/landing/actions", () => ({ joinWaitlist }));

const SAVED: WaitlistState = {
  status: "saved",
  again: false,
  receipt: { firstName: "Maya", emailMasked: "m•••@example.com", jar: "wide", bakes: "weekly", note: "Peak alerts" },
};
const DEMO_LINE = "This is a demo: no email is sent, and sign-ups are deleted within a day.";
const SENT = { firstName: "Maya", email: "maya@example.com", jar: "wide", bakes: "weekly", note: "Peak alerts" };

async function fillIn(user: UserEvent) {
  await user.type(screen.getByLabelText("First name"), "Maya");
  await user.type(screen.getByLabelText("Email"), "maya@example.com");
  await user.selectOptions(screen.getByLabelText("Your jar"), "Wide mouth (86 mm)");
  await user.click(screen.getByRole("radio", { name: "Every week" }));
  await user.type(screen.getByLabelText("Anything you'd like it to do?"), "Peak alerts");
}

const submit = (user: UserEvent) => user.click(screen.getByRole("button", { name: "Join the waitlist" }));

beforeEach(() => {
  joinWaitlist.mockReset();
});

describe("the waitlist form", () => {
  it("points out every missing field on submit and focuses the first", async () => {
    const user = userEvent.setup();
    render(<WaitlistForm />);
    await submit(user);
    for (const message of [
      "Enter your first name.",
      "Enter your email address.",
      "Choose your jar.",
      "Choose how often you bake.",
    ]) {
      expect(screen.getByText(message)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("First name")).toHaveFocus();
    expect(screen.getByLabelText("First name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("First name")).toHaveAccessibleDescription("Enter your first name.");
    expect(joinWaitlist).not.toHaveBeenCalled();
  });

  it("checks a field when the visitor leaves it, and clears the error as they fix it", async () => {
    const user = userEvent.setup();
    render(<WaitlistForm />);
    await user.type(screen.getByLabelText("Email"), "maya@");
    expect(screen.queryByText("Enter an email address like name@example.com.")).not.toBeInTheDocument();
    await user.tab();
    expect(screen.getByText("Enter an email address like name@example.com.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Email"), "example.com");
    expect(screen.queryByText("Enter an email address like name@example.com.")).not.toBeInTheDocument();
  });

  it("sends a complete form once and shows the saved sign-up", async () => {
    joinWaitlist.mockResolvedValue(SAVED);
    const user = userEvent.setup();
    render(<WaitlistForm />);
    await fillIn(user);
    await submit(user);
    const heading = await screen.findByRole("heading", { name: "You're on the list, Maya." });
    await waitFor(() => expect(heading).toHaveFocus());
    for (const text of ["Wide mouth (86 mm)", "Every week", "m•••@example.com", "Peak alerts", DEMO_LINE]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(joinWaitlist).toHaveBeenCalledTimes(1);
    const sent = joinWaitlist.mock.calls[0][1] as FormData;
    expect(Object.fromEntries(sent)).toMatchObject({
      firstName: "Maya",
      email: "maya@example.com",
      jar: "wide",
      bakes: "weekly",
      note: "Peak alerts",
      website: "",
    });
  });

  it.each<[string, WaitlistState, string]>([
    [
      "the hourly limit",
      { status: "limited", message: "That's a lot of sign-ups from your network. Try again in 12 minutes.", values: SENT },
      "That's a lot of sign-ups from your network. Try again in 12 minutes.",
    ],
    [
      "a closed waitlist",
      { status: "closed", values: SENT },
      "The waitlist isn't taking sign-ups right now. Try again later.",
    ],
    [
      "the server's own check",
      { status: "invalid", errors: { email: "Enter an email address like name@example.com." }, values: SENT },
      "Enter an email address like name@example.com.",
    ],
  ])("keeps what was typed when the server refuses: %s", async (_, answer, message) => {
    joinWaitlist.mockResolvedValue(answer);
    const user = userEvent.setup();
    render(<WaitlistForm />);
    await fillIn(user);
    await submit(user);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toHaveValue("Maya");
    expect(screen.getByLabelText("Email")).toHaveValue("maya@example.com");
    expect(screen.getByLabelText("Your jar")).toHaveValue("wide");
    expect(screen.getByRole("radio", { name: "Every week" })).toBeChecked();
    expect(screen.getByLabelText("Anything you'd like it to do?")).toHaveValue("Peak alerts");
  });

  it("tells a repeat from the same browser it's already on the list", async () => {
    joinWaitlist.mockResolvedValue({ ...SAVED, again: true });
    const user = userEvent.setup();
    render(<WaitlistForm />);
    await fillIn(user);
    await submit(user);
    expect(await screen.findByRole("heading", { name: "You're already on the list, Maya." })).toBeInTheDocument();
  });

  it("counts the note's characters", async () => {
    const user = userEvent.setup();
    render(<WaitlistForm />);
    expect(screen.getByText("300 characters left")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Anything you'd like it to do?"), "0123456789");
    expect(screen.getByText("290 characters left")).toBeInTheDocument();
  });

  it("Sign up someone else starts a fresh form", async () => {
    joinWaitlist.mockResolvedValue(SAVED);
    const user = userEvent.setup();
    render(<WaitlistForm />);
    await fillIn(user);
    await submit(user);
    // A link, so it works before the page's JavaScript runs too: it loads the form afresh.
    const again = await screen.findByRole("link", { name: "Sign up someone else" });
    expect(again).toHaveAttribute("href", "/landing/demo#waitlist");
    await user.click(again);
    expect(screen.getByLabelText("First name")).toHaveValue("");
    expect(screen.getByLabelText("First name")).toHaveFocus();
  });
});
