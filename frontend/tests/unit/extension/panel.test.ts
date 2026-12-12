import { within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadPageScripts, resetPageScripts } from "./load";

const PAGE = `
  <button id="before">Somewhere on the page</button>
  <h2>Prices</h2>
  <table id="prices">
    <thead><tr><th>Item</th><th>Price</th><th>Group</th></tr></thead>
    <tbody>
      <tr><td>Pen</td><td>£1.20</td><td rowspan="2">Writing</td></tr>
      <tr><td>Ink</td><td>£2.00</td></tr>
      <tr><td>Pad</td><td>£0.80</td><td>Paper</td></tr>
    </tbody>
  </table>
  <table id="delivery"><caption>Delivery</caption><tr><th>Zone</th><th>Price</th></tr><tr><td>UK</td><td>£4</td></tr></table>`;

const PRICES_TSV = "Item\tPrice\tGroup\r\nPen\t£1.20\tWriting\r\nInk\t£2.00\tWriting\r\nPad\t£0.80\tPaper";

let api: TableExportApi;
let writeText: ReturnType<typeof vi.fn>;
let execCommand: ReturnType<typeof vi.fn>;

beforeEach(() => {
  document.body.innerHTML = PAGE;
  // jsdom has no layout, clipboard or execCommand; the panel's calls to them are stubbed.
  Element.prototype.scrollIntoView = vi.fn();
  writeText = vi.fn().mockResolvedValue(undefined);
  execCommand = vi.fn(() => false);
  Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true });
  api = loadPageScripts("read", "values", "text", "zip", "xlsx", "panel");
});

afterEach(() => {
  if (document.querySelector("[data-table-export]")) api.panel.toggle();
  resetPageScripts();
  document.body.innerHTML = "";
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  delete (navigator as { clipboard?: unknown }).clipboard;
  delete (document as { execCommand?: unknown }).execCommand;
});

/** User events, with the clipboard stubbed afterwards: setting up user-event puts its own clipboard in place. */
function setupUser() {
  const user = userEvent.setup();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return user;
}

function shadowRoot(): ShadowRoot {
  const hosts = document.querySelectorAll("[data-table-export]");
  expect(hosts).toHaveLength(1);
  const shadow = hosts[0].shadowRoot;
  if (!shadow) throw new Error("the panel has no open shadow root");
  return shadow;
}

function open() {
  api.panel.toggle();
  return within(shadowRoot() as unknown as HTMLElement);
}

/** What has focus inside the panel: jest-dom's toHaveFocus can't see into a shadow root. */
const focused = () => shadowRoot().activeElement;

describe("the panel", () => {
  it("toggle opens one panel in a shadow root and toggling again closes it", () => {
    const panel = open();
    expect(panel.getByRole("dialog", { name: "Table Export" })).toBeInTheDocument();
    expect(api.panel.HOST_ATTRIBUTE).toBe("data-table-export");
    api.panel.toggle();
    expect(document.querySelectorAll("[data-table-export]")).toHaveLength(0);
  });

  it("lists the page's tables with names and sizes, or says there are none", () => {
    const panel = open();
    expect(panel.getByText("2 tables on this page")).toBeInTheDocument();
    const entries = panel.getAllByRole("button", { name: /rows ×/ });
    expect(entries.map((entry) => entry.textContent)).toEqual([
      "Prices4 rows × 3 columns",
      "Delivery2 rows × 2 columns",
    ]);
    api.panel.toggle();

    document.getElementById("delivery")!.remove();
    expect(open().getByText("1 table on this page")).toBeInTheDocument();
    api.panel.toggle();

    document.body.innerHTML = "<p>No tables here.</p>";
    const empty = open();
    expect(empty.getByText("No tables on this page. Grids drawn without table elements can't be read.")).toBeInTheDocument();
    expect(empty.queryByRole("button", { name: "Pick on the page" })).toBeNull();
  });

  it("hovering an entry scrolls its table into view", async () => {
    const user = setupUser();
    const panel = open();
    await user.hover(panel.getByRole("button", { name: /^Delivery/ }));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: "center" });
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(document.getElementById("delivery"));
  });

  it("choosing a table shows its first rows with merged cells filled and numbers right-aligned", async () => {
    const user = setupUser();
    const panel = open();
    await user.click(panel.getByRole("button", { name: /^Prices/ }));
    expect(panel.getByRole("heading", { name: "Prices" })).toBeInTheDocument();
    const preview = panel.getByRole("table", { name: "First rows of Prices" });
    const rows = within(preview).getAllByRole("row").map((row) =>
      [...row.querySelectorAll("th, td")].map((cell) => cell.textContent));
    expect(rows).toEqual([["Item", "Price", "Group"], ["Pen", "£1.20", "Writing"], ["Ink", "£2.00", "Writing"], ["Pad", "£0.80", "Paper"]]);
    expect(within(preview).getByText("£1.20")).toHaveClass("number");
    expect(within(preview).getByText("Pen")).not.toHaveClass("number");
    expect(focused()).toBe(panel.getByRole("button", { name: "Copy for Excel or Sheets" }));
  });

  it("Copy puts the copied text on the clipboard and says how many rows", async () => {
    const user = setupUser();
    const panel = open();
    await user.click(panel.getByRole("button", { name: /^Prices/ }));
    await user.click(panel.getByRole("button", { name: "Copy for Excel or Sheets" }));
    expect(writeText).toHaveBeenCalledWith(PRICES_TSV);
    expect(panel.getByRole("status")).toHaveTextContent("Copied 4 rows");
  });

  it("a clipboard refusal says so", async () => {
    writeText.mockRejectedValue(new DOMException("Write permission denied.", "NotAllowedError"));
    const user = setupUser();
    const panel = open();
    await user.click(panel.getByRole("button", { name: /^Prices/ }));
    await user.click(panel.getByRole("button", { name: "Copy for Excel or Sheets" }));
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(panel.getByRole("status")).toHaveTextContent(
      "Chrome didn't let the page use the clipboard. Download a file instead.");
  });

  it("Esc closes the panel and puts focus back where it was", async () => {
    const user = setupUser();
    document.getElementById("before")!.focus();
    const panel = open();
    expect(focused()).toBe(panel.getByRole("button", { name: "Pick on the page" }));
    await user.keyboard("{Escape}");
    expect(document.querySelector("[data-table-export]")).toBeNull();
    expect(document.getElementById("before")).toHaveFocus();
  });

  it("keys pressed in the panel, Esc included, don't reach the page's own shortcuts", async () => {
    const user = setupUser();
    const heard: string[] = [];
    const listening = new AbortController();
    for (const type of ["keydown", "keypress", "keyup"]) {
      window.addEventListener(type, (event) => heard.push(`${type} ${(event as KeyboardEvent).key}`),
        { signal: listening.signal });
    }
    try {
      open();
      await user.keyboard("k{Escape>}");
      expect(document.querySelector("[data-table-export]")).toBeNull();
      expect(heard).toEqual([]);
    } finally {
      listening.abort();
    }
  });

  it("two tables under one heading are listed and saved under numbered names", async () => {
    document.body.insertAdjacentHTML("beforeend", `
      <h2>Stock</h2>
      <table><tr><th>Item</th><th>Count</th></tr><tr><td>Pen</td><td>40</td></tr></table>
      <table><tr><th>Item</th><th>Count</th></tr><tr><td>Ink</td><td>12</td></tr></table>`);
    // jsdom can't make object URLs or download; what the panel would save is recorded instead.
    const { createObjectURL, revokeObjectURL } = URL;
    Object.assign(URL, { createObjectURL: () => "blob:table", revokeObjectURL: () => {} });
    const saved: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
    try {
      const user = setupUser();
      const panel = open();
      const names = panel.getAllByRole("button", { name: /rows ×/ }).map((entry) => entry.querySelector(".name")?.textContent);
      expect(names).toEqual(["Prices", "Delivery", "Stock", "Stock (2)"]);
      await user.click(panel.getByRole("button", { name: /^Stock \(2\)/ }));
      expect(panel.getByRole("heading", { name: "Stock (2)" })).toBeInTheDocument();
      await user.click(panel.getByRole("button", { name: "Download CSV" }));
      expect(saved).toEqual(["stock-2.csv"]);
      expect(panel.getByRole("status")).toHaveTextContent("Saved stock-2.csv");
    } finally {
      click.mockRestore();
      Object.assign(URL, { createObjectURL, revokeObjectURL });
    }
  });

  it("Back to all tables returns to the list with the table's entry focused", async () => {
    const user = setupUser();
    const panel = open();
    await user.click(panel.getByRole("button", { name: /^Delivery/ }));
    await user.click(panel.getByRole("button", { name: "Back to all tables" }));
    expect(focused()).toBe(panel.getByRole("button", { name: /^Delivery/ }));
  });

  it("Look again finds a table added after the panel opened", async () => {
    const user = setupUser();
    const panel = open();
    document.body.insertAdjacentHTML("beforeend",
      `<table aria-label="Minimum order"><tr><th>Order</th><th>Discount</th></tr><tr><td>£100</td><td>5%</td></tr></table>`);
    await user.click(panel.getByRole("button", { name: "Look again" }));
    expect(panel.getByText("3 tables on this page")).toBeInTheDocument();
    expect(panel.getByRole("button", { name: /^Minimum order/ })).toBeInTheDocument();
  });

  it("reads the table again when exporting, so later changes on the page are included", async () => {
    const user = setupUser();
    const panel = open();
    await user.click(panel.getByRole("button", { name: /^Prices/ }));
    document.querySelector("#prices tbody td")!.textContent = "Pencil";
    await user.click(panel.getByRole("button", { name: "Copy for Excel or Sheets" }));
    expect(writeText).toHaveBeenCalledWith(PRICES_TSV.replace("Pen\t", "Pencil\t"));
  });

  it("picking on the page chooses the table clicked, and the click doesn't reach the page", async () => {
    const user = setupUser();
    const panel = open();
    const pageClicks = vi.fn();
    document.getElementById("delivery")!.addEventListener("click", pageClicks);
    await user.click(panel.getByRole("button", { name: "Pick on the page" }));
    expect(panel.getByRole("status")).toHaveTextContent("Click a table on the page. Esc cancels.");
    await user.click(document.querySelector("#delivery td")!);
    expect(pageClicks).not.toHaveBeenCalled();
    expect(panel.getByRole("heading", { name: "Delivery" })).toBeInTheDocument();
  });

  it("Esc while picking stops picking and keeps the panel open", async () => {
    const user = setupUser();
    const panel = open();
    await user.click(panel.getByRole("button", { name: "Pick on the page" }));
    await user.keyboard("{Escape}");
    expect(document.querySelector("[data-table-export]")).not.toBeNull();
    expect(panel.getByRole("status")).toHaveTextContent("");
    const pageClicks = vi.fn();
    document.getElementById("delivery")!.addEventListener("click", pageClicks);
    await user.click(document.querySelector("#delivery td")!);
    expect(pageClicks).toHaveBeenCalledOnce();
  });
});
