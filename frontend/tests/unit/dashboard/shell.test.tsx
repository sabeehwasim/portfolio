import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ActionForm } from "@/features/dashboard/components/ActionForm";
import { ExpiredCard } from "@/features/dashboard/components/ExpiredCard";
import { FeedbackProvider, FeedbackRegion } from "@/features/dashboard/components/Feedback";
import { StartCard } from "@/features/dashboard/components/StartCard";
import type { ActionResult } from "@/features/dashboard/copies";
import { BUSY_MESSAGE, EXPIRED_TITLE, START_TEXT } from "@/features/dashboard/copy";

describe("the way into the demo", () => {
  it("explains the copy and offers one button", () => {
    render(<StartCard action={async () => ({ status: "idle" })} />);
    expect(screen.getByText(START_TEXT)).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Open the demo" })).toBeEnabled();
  });

  it("says the demo is busy instead of failing", async () => {
    render(<StartCard action={async () => ({ status: "busy" })} />);
    await userEvent.click(screen.getByRole("button", { name: "Open the demo" }));
    expect(await screen.findByText(BUSY_MESSAGE)).toBeInTheDocument();
  });

  it("offers a new copy when the old one expired", () => {
    render(<ExpiredCard action={async () => ({ status: "idle" })} />);
    expect(screen.getByRole("heading", { name: EXPIRED_TITLE })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start a new copy" })).toBeInTheDocument();
  });
});

describe("action feedback", () => {
  it("disables the button while working and announces the result", async () => {
    let finish!: (r: ActionResult) => void;
    render(
      <FeedbackProvider>
        <ActionForm
          action={() => new Promise((r) => (finish = r))}
          fields={{ orderId: 70 }}
          label="Mark packed"
          pendingLabel="Marking…"
        />
        <FeedbackRegion />
      </FeedbackProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Mark packed" }));
    expect(screen.getByRole("button", { name: "Marking…" })).toBeDisabled();
    finish({ status: "ok", message: "Order #10070 marked packed" });
    expect(await screen.findByRole("status")).toHaveTextContent("Order #10070 marked packed");
  });
});
