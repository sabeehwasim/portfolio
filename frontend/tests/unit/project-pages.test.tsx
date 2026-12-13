import { statSync } from "node:fs";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BookingOverviewPage, { metadata as bookingMetadata } from "@/app/(site)/booking/page";
import ChromeExtensionOverviewPage from "@/app/(site)/chrome-extension/page";
import LandingOverviewPage from "@/app/(site)/landing/page";
import ScraperOverviewPage from "@/app/(site)/scraper/page";
import TasksOverviewPage from "@/app/(site)/tasks/page";
import WordPressPluginOverviewPage, { metadata as wordPressPluginMetadata } from "@/app/(site)/wordpress-plugin/page";
import { DemoBar } from "@/components/project/DemoBar";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { demoBlueprint, playgroundUrl } from "@/features/wordpress/blueprint";
import { codeUrl } from "@/lib/projects";
import { SITE } from "@/lib/site";
import { makeProject } from "../fixtures/projects";

vi.mock("@/features/booking/actions", () => ({ openDemoAction: vi.fn() }));

const full = makeProject({
  slug: "full",
  group: "main",
  title: "Full project",
  summary: "Does the whole job.",
  tech: ["Next.js", "PostgreSQL"],
  actionLabel: "Open the demo",
  demoHref: "/full/demo",
  problem: "Too many spreadsheets.",
  screenshot: "/media/full/hero.png",
  overview: {
    problem: "The owner tracks orders in five spreadsheets.",
    built: "A single dashboard that reads from one database.",
    features: ["Live stock levels", "Low-stock alerts"],
  },
});

const bare = makeProject({ slug: "bare", title: "Bare project", summary: "Short summary." });

describe("ProjectOverview", () => {
  it("shows the title, summary and demo note", () => {
    render(<ProjectOverview project={full} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Full project");
    expect(screen.getByText("Does the whole job.")).toBeInTheDocument();
    expect(screen.getByText(SITE.demoNote)).toBeInTheDocument();
  });

  it("shows the write-up sections with their content", () => {
    render(<ProjectOverview project={full} />);
    expect(screen.getByRole("heading", { name: "The problem" })).toBeInTheDocument();
    expect(screen.getByText("The owner tracks orders in five spreadsheets.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "What I built" })).toBeInTheDocument();
    expect(screen.getByText("A single dashboard that reads from one database.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Key features" })).toBeInTheDocument();
    expect(screen.getByText("Live stock levels")).toBeInTheDocument();
    expect(screen.getByText("Low-stock alerts")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tech used" })).toBeInTheDocument();
    expect(screen.getByText("Next.js, PostgreSQL")).toBeInTheDocument();
  });

  it("links to the demo and the code", () => {
    render(<ProjectOverview project={full} />);
    expect(screen.getByRole("link", { name: "Open the demo" })).toHaveAttribute("href", "/full/demo");
    expect(screen.getByRole("link", { name: "View code" })).toHaveAttribute("href", codeUrl(full));
  });

  it("shows the screenshot when there is one", () => {
    render(<ProjectOverview project={full} />);
    expect(screen.getByRole("img", { name: "Screenshot of Full project" })).toBeInTheDocument();
  });

  it("heads the screenshot with the demo's address, or the screenshot's own when it's of another page", () => {
    const { unmount } = render(<ProjectOverview project={full} />);
    expect(screen.getByText("/full/demo")).toBeInTheDocument();
    unmount();
    render(<ProjectOverview project={{ ...full, demoHref: "/full#video", screenshotAddress: "/full/sample" }} />);
    expect(screen.getByText("/full/sample")).toBeInTheDocument();
    expect(screen.queryByText("/full#video")).toBeNull();
  });

  it("leaves out the write-up until it exists, keeping the essentials", () => {
    render(<ProjectOverview project={bare} />);
    for (const name of ["The problem", "What I built", "Key features", "Tech used"]) {
      expect(screen.queryByRole("heading", { name })).toBeNull();
    }
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Bare project");
    expect(screen.getByText("Short summary.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try it" })).toHaveAttribute("href", "/bare/demo");
    expect(screen.getByRole("link", { name: "View code" })).toHaveAttribute("href", codeUrl(bare));
  });

  it("uses the given action instead of the demo link", () => {
    render(<ProjectOverview project={full} action={<button type="button">Try it live</button>} />);
    expect(screen.getByRole("button", { name: "Try it live" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open the demo" })).toBeNull();
    expect(screen.getByRole("link", { name: "View code" })).toHaveAttribute("href", codeUrl(full));
  });

  it("shows the video after the screenshot, as WebM and then as MP4 for older Safari", () => {
    render(<ProjectOverview project={full} video={{ webm: "/media/full/demo.webm", mp4: "/media/full/demo.mp4" }} />);
    const video = screen.getByLabelText("Video of Full project");
    expect(video.tagName).toBe("VIDEO");
    expect(video).toHaveAttribute("controls");
    expect(video).toHaveAttribute("preload", "none");
    expect(video).toHaveAttribute("poster", "/media/full/hero.png");
    const sources = [...video.querySelectorAll("source")].map((source) => [source.getAttribute("src"), source.type]);
    expect(sources).toEqual([
      ["/media/full/demo.webm", "video/webm"],
      ["/media/full/demo.mp4", "video/mp4"],
    ]);
    const screenshot = screen.getByRole("img", { name: "Screenshot of Full project" });
    expect(screenshot.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("uses the video's own poster when it has one, so the page doesn't show one picture twice", () => {
    const video = { webm: "/media/full/demo.webm", mp4: "/media/full/demo.mp4", poster: "/media/full/reports.png" };
    render(<ProjectOverview project={full} video={video} />);
    expect(screen.getByLabelText("Video of Full project")).toHaveAttribute("poster", "/media/full/reports.png");
  });

  it("an overview's video box is the #video target", () => {
    render(<ProjectOverview project={full} video={{ webm: "/media/full/demo.webm", mp4: "/media/full/demo.mp4" }} />);
    const target = document.getElementById("video");
    expect(target).not.toBeNull();
    expect(target).toContainElement(screen.getByLabelText("Video of Full project"));
  });

  it("a project's own sections come after the video and before the write-up", () => {
    render(
      <ProjectOverview project={full} video={{ webm: "/media/full/demo.webm", mp4: "/media/full/demo.mp4" }}>
        <section aria-labelledby="own">
          <h2 id="own">Install it</h2>
        </section>
      </ProjectOverview>,
    );
    const video = screen.getByLabelText("Video of Full project");
    const own = screen.getByRole("region", { name: "Install it" });
    const writeUp = screen.getByRole("heading", { name: "The problem" });
    expect(video.compareDocumentPosition(own) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(own.compareDocumentPosition(writeUp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("has no video unless one is given", () => {
    render(<ProjectOverview project={full} />);
    expect(screen.queryByLabelText("Video of Full project")).toBeNull();
  });

  it("lists the overview's own tech when it has one", () => {
    const withTech = { ...full, overview: { ...full.overview!, tech: ["Next.js", "React", "Vitest"] } };
    render(<ProjectOverview project={withTech} />);
    expect(screen.getByText("Next.js, React, Vitest")).toBeInTheDocument();
    expect(screen.queryByText("Next.js, PostgreSQL")).toBeNull();
  });

  it("tags hidden projects", () => {
    const { unmount } = render(<ProjectOverview project={{ ...bare, status: "hidden" }} />);
    expect(screen.getByText("Not public yet")).toBeInTheDocument();
    unmount();
    render(<ProjectOverview project={bare} />);
    expect(screen.queryByText("Not public yet")).toBeNull();
  });
});

describe("DemoBar", () => {
  it("links back to the portfolio and to the code, with the demo note", () => {
    render(<DemoBar project={full} />);
    expect(screen.getByRole("link", { name: "Back to portfolio" })).toHaveAttribute("href", "/");
    expect(screen.getByText(SITE.demoNote)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View code" })).toHaveAttribute("href", codeUrl(full));
  });
});

describe("the web scraper's, the landing page's and the task board's overview pages", () => {
  it.each([
    { slug: "scraper", Page: ScraperOverviewPage, title: "Web scraper", action: "Run it" },
    { slug: "landing", Page: LandingOverviewPage, title: "Landing page", action: "View the page" },
    { slug: "tasks", Page: TasksOverviewPage, title: "Task board", action: "Open the board" },
  ])("/$slug shows its title, its demo link and its video as WebM and then MP4", ({ slug, Page, title, action }) => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title);
    expect(screen.getByRole("link", { name: action })).toHaveAttribute("href", `/${slug}/demo`);
    expect(screen.getByRole("img", { name: `Screenshot of ${title}` })).toBeInTheDocument();
    const video = screen.getByLabelText(`Video of ${title}`);
    const sources = [...video.querySelectorAll("source")].map((source) => [source.getAttribute("src"), source.type]);
    expect(sources).toEqual([
      [`/media/${slug}/demo.webm`, "video/webm"],
      [`/media/${slug}/demo.mp4`, "video/mp4"],
    ]);
  });
});

describe("the booking system's overview page", () => {
  it("has the write-up, a button that opens the demo, the calendar and the video", () => {
    render(<BookingOverviewPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Booking system");
    expect(screen.getByRole("button", { name: "Book a test appointment" })).toBeInTheDocument();
    expect(screen.getByText(/A small hair studio takes every booking by phone/)).toBeInTheDocument();
    expect(screen.getByText(/A database rule that makes double bookings impossible/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Screenshot of Booking system" })).toBeInTheDocument();
    expect(screen.getByText("/booking/demo/calendar")).toBeInTheDocument();
    const video = screen.getByLabelText("Video of Booking system");
    const sources = [...video.querySelectorAll("source")].map((source) => [source.getAttribute("src"), source.type]);
    expect(sources).toEqual([
      ["/media/booking/demo.webm", "video/webm"],
      ["/media/booking/demo.mp4", "video/mp4"],
    ]);
    expect(bookingMetadata.title).toBe("Booking system");
  });
});

describe("the Chrome extension's overview page", () => {
  beforeEach(() => vi.stubEnv("VERCEL_ENV", "production"));
  afterEach(() => vi.unstubAllEnvs());

  it("the Chrome extension page has the install steps, the Developer mode line, the download with its size and the sample link", () => {
    render(<ChromeExtensionOverviewPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Chrome extension");
    expect(screen.getByRole("link", { name: "Watch the demo" })).toHaveAttribute("href", "/chrome-extension#video");

    const install = screen.getByRole("region", { name: "Install it" });
    const kilobytes = Math.ceil(statSync("public/downloads/table-export.zip").size / 1024);
    const download = within(install).getByRole("link", { name: `Download Table Export (${kilobytes} KB)` });
    expect(download).toHaveAttribute("href", "/downloads/table-export.zip");
    expect(download).toHaveAttribute("download");
    expect(within(install).getAllByRole("listitem").map((step) => step.textContent)).toEqual([
      "Unzip the file.",
      "In Chrome, open chrome://extensions.",
      "Turn on Developer mode, at the top right.",
      "Choose Load unpacked and pick the table-export folder.",
      "Pin Table Export from the puzzle-piece menu, so its button stays in the toolbar.",
    ]);
    expect(
      within(install).getByText("Keep Developer mode on: Chrome turns unpacked extensions off without it."),
    ).toBeInTheDocument();
    expect(
      within(install).getByText("It reads a page only when you press its button, and sends nothing anywhere."),
    ).toBeInTheDocument();
    expect(within(install).getByRole("link", { name: "Try it on a sample price list" })).toHaveAttribute(
      "href",
      "/chrome-extension/sample",
    );
  });

  it("shows the panel as its cover, then the video with picking on the page as its poster, as WebM and then MP4", () => {
    render(<ChromeExtensionOverviewPage />);
    expect(screen.getByRole("img", { name: "Screenshot of Chrome extension" })).toHaveAttribute(
      "src",
      expect.stringContaining("panel.png"),
    );
    // The cover is of the sample page, not of the video the demo link points at.
    expect(screen.getByText("/chrome-extension/sample")).toBeInTheDocument();
    const video = screen.getByLabelText("Video of Chrome extension");
    expect(video).toHaveAttribute("poster", "/media/chrome-extension/pick.png");
    const sources = [...video.querySelectorAll("source")].map((source) => [source.getAttribute("src"), source.type]);
    expect(sources).toEqual([
      ["/media/chrome-extension/demo.webm", "video/webm"],
      ["/media/chrome-extension/demo.mp4", "video/mp4"],
    ]);
    expect(document.getElementById("video")).toContainElement(video);
  });
});

describe("the WordPress plugin's overview page", () => {
  const SHA = "3f9c2b7e1d4a5c6b8e9f0a1b2c3d4e5f6a7b8c9d";
  beforeEach(() => vi.stubEnv("VERCEL_ENV", "production"));
  afterEach(() => vi.unstubAllEnvs());

  it("says what the plugin does, for search results and shared links", () => {
    expect(wordPressPluginMetadata.title).toBe("WordPress plugin");
    expect(wordPressPluginMetadata.description).toBe(
      "A WordPress plugin that shows a shop's opening hours and special days, and tells visitors whether it's open right now. Try it in a real WordPress site in your browser.",
    );
  });

  it("starts the demo site with the plugin from the deployed commit, only when asked", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", SHA);
    render(<WordPressPluginOverviewPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("WordPress plugin");
    expect(screen.getByRole("link", { name: "Open in WordPress" })).toHaveAttribute("href", "/wordpress-plugin#try");

    const section = screen.getByRole("region", { name: "Try it in WordPress" });
    expect(section.querySelector("iframe")).toBeNull();
    await userEvent.click(within(section).getByRole("button", { name: "Start the demo site" }));
    expect(within(section).getByTitle("Opening Hours demo site in WordPress Playground")).toHaveAttribute(
      "src",
      playgroundUrl(demoBlueprint({ kind: "git", ref: SHA, refType: "commit" })),
    );
  });

  it("offers the plugin's zip with its real size", () => {
    render(<WordPressPluginOverviewPage />);
    const section = screen.getByRole("region", { name: "Try it in WordPress" });
    const kilobytes = Math.ceil(statSync("public/downloads/sw-opening-hours.zip").size / 1024);
    expect(within(section).getByRole("link", { name: `Download the plugin (${kilobytes} KB)` })).toHaveAttribute(
      "href",
      "/downloads/sw-opening-hours.zip",
    );
  });

  it("shows the bakery's page as its cover, then the video with the settings page as its poster, as WebM and then MP4", () => {
    render(<WordPressPluginOverviewPage />);
    expect(screen.getByRole("img", { name: "Screenshot of WordPress plugin" })).toHaveAttribute(
      "src",
      expect.stringContaining("page.png"),
    );
    expect(screen.getByText("/visit-us/")).toBeInTheDocument();
    const video = screen.getByLabelText("Video of WordPress plugin");
    expect(video).toHaveAttribute("poster", "/media/wordpress-plugin/settings.png");
    const sources = [...video.querySelectorAll("source")].map((source) => [source.getAttribute("src"), source.type]);
    expect(sources).toEqual([
      ["/media/wordpress-plugin/demo.webm", "video/webm"],
      ["/media/wordpress-plugin/demo.mp4", "video/mp4"],
    ]);
    expect(document.getElementById("video")).toContainElement(video);
  });
});
