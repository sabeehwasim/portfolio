import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TryInWordPress } from "@/features/wordpress/components/TryInWordPress";

const PLAYGROUND = "https://playground.wordpress.net/#%7B%22landingPage%22%3A%22%2Fvisit-us%2F%22%7D";
const TITLE = "Opening Hours demo site in WordPress Playground";

function renderSection() {
  render(<TryInWordPress playground={PLAYGROUND} download={{ href: "/downloads/sw-opening-hours.zip", size: "31 KB" }} />);
  return screen.getByRole("region", { name: "Try it in WordPress" });
}

describe("Try it in WordPress", () => {
  it("Try it in WordPress loads nothing until the button is pressed", async () => {
    const section = renderSection();
    expect(section).toHaveAttribute("id", "try");
    expect(
      within(section).getByText(
        "A real WordPress site with the plugin installed starts in your browser. It downloads about 15 MB, and anything you change stays on your device.",
      ),
    ).toBeInTheDocument();
    expect(section.querySelector("iframe")).toBeNull();
    expect(within(section).queryByRole("link", { name: "Open the demo site in a new tab" })).toBeNull();

    await userEvent.click(within(section).getByRole("button", { name: "Start the demo site" }));

    const frame = within(section).getByTitle(TITLE);
    expect(frame.tagName).toBe("IFRAME");
    expect(frame).toHaveAttribute("src", PLAYGROUND);
    expect(frame).toHaveAttribute("width", "100%");
    expect(frame).toHaveAttribute("height", "720");
    expect(frame).toHaveAttribute("loading", "eager");
    // The site gets the keyboard, now that the button that started it is gone.
    expect(frame).toHaveFocus();
    expect(within(section).queryByRole("button", { name: "Start the demo site" })).toBeNull();
    const newTab = within(section).getByRole("link", { name: "Open the demo site in a new tab" });
    expect(newTab).toHaveAttribute("href", PLAYGROUND);
    expect(newTab).toHaveAttribute("target", "_blank");
    expect(newTab).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("offers the plugin's zip with its size, and how to install it", () => {
    const section = renderSection();
    const download = within(section).getByRole("link", { name: "Download the plugin (31 KB)" });
    expect(download).toHaveAttribute("href", "/downloads/sw-opening-hours.zip");
    expect(download).toHaveAttribute("download");
    expect(within(section).getByText("Upload it in Plugins, Add New Plugin, Upload Plugin.")).toBeInTheDocument();
  });
});
