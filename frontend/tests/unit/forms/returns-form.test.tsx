import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FormsDemoPage from "@/app/(demo)/forms/demo/page";
import FormsOverviewPage from "@/app/(site)/forms/page";
import type { ReturnState } from "@/features/forms/actions";
import { FORMS_VARIABLES } from "@/features/forms/config";
import { ReturnsForm } from "@/features/forms/components/ReturnsForm";
import { TestModeBanner } from "@/features/forms/components/TestModeBanner";

const { sendReturn } = vi.hoisted(() => ({ sendReturn: vi.fn() }));
vi.mock("@/features/forms/actions", () => ({ sendReturn }));

const TEXT = "Return RT-7K2M9Q · DW-10482 · 1 × Dot Grid Notebook A5, Black · Arrived damaged · Damaged · wants a refund";
const CELLS = [
  "2026-12-12 17:42",
  "RT-7K2M9Q",
  "DW-10482",
  "Dot Grid Notebook A5, Black",
  "1",
  "Arrived damaged",
  "Damaged",
  "A refund",
];
const SAVED: ReturnState = {
  status: "saved",
  mode: "live",
  reference: "RT-7K2M9Q",
  row: 14,
  hidden: 12,
  cells: CELLS,
  alert: { sent: true, at: "2026-12-12T17:42:05.000Z", text: TEXT },
};
const SENT = { order: "DW-10482", item: "NBK-DOT-A5-BLACK", quantity: "1", reason: "damaged", condition: "damaged", wants: "refund" };

async function fillIn(user: UserEvent) {
  await user.type(screen.getByLabelText("Order number"), "dw 10482");
  await user.selectOptions(screen.getByLabelText("Item"), "Dot Grid Notebook A5, Black");
  await user.selectOptions(screen.getByLabelText("Reason"), "Arrived damaged");
  await user.click(screen.getByRole("radio", { name: "Damaged" }));
  await user.click(screen.getByRole("radio", { name: "A refund" }));
}

const submit = (user: UserEvent) => user.click(screen.getByRole("button", { name: "Send return request" }));

beforeEach(() => {
  sendReturn.mockReset();
});

describe("the returns form", () => {
  it("checks each field on leaving it, and clears the error as it's fixed", async () => {
    const user = userEvent.setup();
    render(<ReturnsForm />);
    const order = screen.getByLabelText("Order number");
    const hint = "It's on your order confirmation, like DW-10482.";
    await user.type(order, "dw 1048");
    expect(order).not.toHaveAttribute("aria-invalid");
    expect(order).toHaveAccessibleDescription(hint);
    await user.tab();
    expect(order).toHaveAttribute("aria-invalid", "true");
    expect(order).toHaveAccessibleDescription(`${hint} Order numbers are DW and five digits, like DW-10482.`);
    await user.type(order, "2");
    expect(order).not.toHaveAttribute("aria-invalid");
    expect(order).toHaveAccessibleDescription(hint);
    // Leaving it right tidies it into the shop's own form.
    await user.tab();
    expect(order).toHaveValue("DW-10482");
  });

  it("points out every missing choice on submit and focuses the first, sending nothing", async () => {
    const user = userEvent.setup();
    render(<ReturnsForm />);
    await user.type(screen.getByLabelText("Order number"), "DW-10482");
    await submit(user);
    for (const message of [
      "Choose the item you're returning.",
      "Choose a reason for the return.",
      "Choose the item's condition.",
      "Choose a refund, an exchange or store credit.",
    ]) {
      expect(screen.getByText(message)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Item")).toHaveFocus();
    expect(screen.getByLabelText("Quantity")).toHaveValue("1");
    expect(sendReturn).not.toHaveBeenCalled();
  });

  it("keeps every value on a refusal and says why", async () => {
    sendReturn.mockResolvedValue({
      status: "limited",
      message: "That's a lot of requests from your network. Try again in 18 minutes.",
      values: SENT,
    });
    const user = userEvent.setup();
    render(<ReturnsForm />);
    await fillIn(user);
    await submit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That's a lot of requests from your network. Try again in 18 minutes.",
    );
    expect(screen.getByLabelText("Order number")).toHaveValue("DW-10482");
    expect(screen.getByLabelText("Item")).toHaveValue("NBK-DOT-A5-BLACK");
    expect(screen.getByLabelText("Reason")).toHaveValue("damaged");
    expect(screen.getByRole("radio", { name: "Damaged" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "A refund" })).toBeChecked();
    expect(Object.fromEntries(sendReturn.mock.calls[0][1] as FormData)).toMatchObject({ ...SENT, website: "" });
  });

  it("shows the row panel and alert line: the header, the visitor's own row at its number and the hidden count", async () => {
    sendReturn.mockResolvedValue(SAVED);
    const user = userEvent.setup();
    render(<ReturnsForm />);
    await fillIn(user);
    await submit(user);
    const heading = await screen.findByRole("heading", { name: "Return RT-7K2M9Q is in the Returns sheet, row 14" });
    await waitFor(() => expect(heading).toHaveFocus());

    const sheet = screen.getByRole("table", { name: "The sheet's header and your row" });
    const [header, , yours] = within(sheet).getAllByRole("row");
    // The row numbers' column is named for screen readers; on screen it shows the header's own number.
    expect(within(header).getAllByRole("columnheader")[0]).toHaveAccessibleName("Row");
    expect(within(header).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "1",
      "Received (UTC)",
      "Reference",
      "Order",
      "Item",
      "Qty",
      "Reason",
      "Condition",
      "Wants",
    ]);
    expect(within(sheet).getByText("12 rows from other people are hidden")).toBeInTheDocument();
    expect(within(yours).getByRole("rowheader")).toHaveTextContent("14");
    expect(within(yours).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(CELLS);

    expect(screen.getByText("Team chat: sent at 17:42 UTC")).toBeInTheDocument();
    expect(screen.getByText(TEXT)).toBeInTheDocument();
  });

  it("says when the alert wasn't sent: Row saved. Team chat: not sent, the chat didn't answer in time.", async () => {
    sendReturn.mockResolvedValue({ ...SAVED, alert: { sent: false, text: TEXT, reason: "timeout" } });
    const user = userEvent.setup();
    render(<ReturnsForm />);
    await fillIn(user);
    await submit(user);
    expect(
      await screen.findByText("Row saved. Team chat: not sent, the chat didn't answer in time."),
    ).toBeInTheDocument();
    expect(screen.getByText(TEXT)).toBeInTheDocument();
  });

  it("names the test sheet and leaves out the hidden count for the first row", async () => {
    sendReturn.mockResolvedValue({ ...SAVED, mode: "test", row: 2, hidden: 0 });
    const user = userEvent.setup();
    render(<ReturnsForm />);
    await fillIn(user);
    await submit(user);
    expect(await screen.findByRole("heading", { name: "Return RT-7K2M9Q is in the test sheet, row 2" })).toBeInTheDocument();
    expect(screen.queryByText(/hidden/)).not.toBeInTheDocument();
    expect(screen.getByText("Test chat: sent at 17:42 UTC")).toBeInTheDocument();
  });

  it("Send another request starts an empty form", async () => {
    sendReturn.mockResolvedValue({ ...SAVED, hidden: 1, row: 3 });
    const user = userEvent.setup();
    render(<ReturnsForm />);
    await fillIn(user);
    await submit(user);
    expect(await screen.findByText("1 row from someone else is hidden")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Send another request" }));
    await waitFor(() => expect(screen.getByLabelText("Order number")).toHaveFocus());
    expect(screen.getByLabelText("Order number")).toHaveValue("");
    expect(screen.getByLabelText("Item")).toHaveValue("");
  });
});

describe("TestModeBanner", () => {
  it("shows the test-mode banner: Test mode: no real sheet or chat is connected", () => {
    render(<TestModeBanner />);
    expect(screen.getByRole("note")).toHaveTextContent(/^Test mode: no real sheet or chat is connected\./);
  });
});

describe("the forms pages", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("the overview and demo pages are not found in production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(() => FormsOverviewPage()).toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    expect(() => FormsDemoPage()).toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  it("on a preview, the overview links to the demo", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    render(<FormsOverviewPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Form to Google Sheets");
    expect(screen.getByRole("link", { name: "Send a test entry" })).toHaveAttribute("href", "/forms/demo");
  });

  it("on a preview with nothing connected, the demo shows the form under the test-mode banner", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    for (const name of FORMS_VARIABLES) vi.stubEnv(name, "");
    render(<FormsDemoPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Start a return" })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Test mode: no real sheet or chat is connected");
    expect(screen.getByRole("button", { name: "Send return request" })).toBeInTheDocument();
  });

  it("shows no banner once the sheet and chat are connected", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "returns-bot@dotwell-demo.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_PRIVATE_KEY", "-----BEGIN PRIVATE KEY-----\\nMIIBVQ\\n-----END PRIVATE KEY-----\\n");
    vi.stubEnv("FORMS_SHEET_ID", "1a2B3c4D5e6F7g8H9i0J");
    vi.stubEnv("FORMS_ALERT_WEBHOOK_URL", "https://discord.com/api/webhooks/1234567890/hook-secret-value");
    render(<FormsDemoPage />);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });
});
