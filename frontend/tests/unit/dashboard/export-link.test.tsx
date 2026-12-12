import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExportLink } from "@/features/dashboard/components/ExportLink";
import { FeedbackProvider, FeedbackRegion } from "@/features/dashboard/components/Feedback";
import { BUSY_MESSAGE, EXPIRED_TITLE } from "@/features/dashboard/copy";

const HREF = "/dashboard/demo/orders/export.csv?status=packed";
const FILENAME = "dotwell-orders-2026-12-12.csv";

function showLink(answer: () => Promise<Response>) {
  const fetch = vi.fn(answer);
  vi.stubGlobal("fetch", fetch);
  const save = vi.fn<(file: Blob, name: string) => void>();
  render(
    <FeedbackProvider>
      <ExportLink href={HREF} save={save}>
        Export CSV
      </ExportLink>
      <FeedbackRegion />
    </FeedbackProvider>,
  );
  return { fetch, save, link: screen.getByRole("link", { name: "Export CSV" }) };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Export CSV", () => {
  it("says it's exporting until the file arrives", async () => {
    const user = userEvent.setup();
    let answer: (response: Response) => void = () => {};
    const { save, link } = showLink(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );

    await user.click(link);

    expect(link).toHaveTextContent("Exporting…");
    expect(link).toHaveAttribute("aria-busy", "true");
    answer(new Response("sku\n", { headers: { "Content-Disposition": `attachment; filename="${FILENAME}"` } }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(link).toHaveTextContent("Export CSV");
    expect(link).not.toHaveAttribute("aria-busy");
  });

  it("keeps the export's address, so it still works as a plain link", () => {
    const { link } = showLink(async () => new Response(""));
    expect(link).toHaveAttribute("href", HREF);
  });

  it("downloads the file under the name the server gives it", async () => {
    const user = userEvent.setup();
    const csv = "sku,stock\nPEN-1,5\n";
    const { fetch, save, link } = showLink(
      async () =>
        new Response(csv, {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="${FILENAME}"`,
          },
        }),
    );

    await user.click(link);

    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(fetch).toHaveBeenCalledWith(HREF, expect.objectContaining({ redirect: "manual" }));
    const [file, name] = save.mock.calls[0];
    expect(name).toBe(FILENAME);
    expect(await file.text()).toBe(csv);
  });

  it.each([
    { what: "the hourly limit", answer: async () => new Response(BUSY_MESSAGE, { status: 429 }) },
    { what: "a database failure", answer: async () => new Response(BUSY_MESSAGE, { status: 503 }) },
    {
      what: "a lost connection",
      answer: async (): Promise<Response> => {
        throw new TypeError("Failed to fetch");
      },
    },
  ])("an export refused by $what says the demo is busy and stays on the page", async ({ answer }) => {
    const user = userEvent.setup();
    const { save, link } = showLink(answer);

    await user.click(link);

    expect(await screen.findByText(BUSY_MESSAGE)).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it("an export from an expired copy shows the expired notice", async () => {
    const user = userEvent.setup();
    // The route sends a copy that has gone back to the start card; fetch sees that redirect unfollowed.
    const { save, link } = showLink(
      async () => ({ type: "opaqueredirect", ok: false, status: 0, headers: new Headers() }) as Response,
    );

    await user.click(link);

    expect(await screen.findByText(EXPIRED_TITLE)).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it("leaves a click with a modifier key, as for a new tab, to the browser", async () => {
    const user = userEvent.setup();
    const { fetch, link } = showLink(async () => new Response(""));
    // jsdom can't open a tab: stop it trying once the link has had its turn.
    const stop = (event: Event) => event.preventDefault();
    document.addEventListener("click", stop);

    await user.keyboard("{Control>}");
    await user.click(link);
    await user.keyboard("{/Control}");

    document.removeEventListener("click", stop);
    expect(fetch).not.toHaveBeenCalled();
  });
});
