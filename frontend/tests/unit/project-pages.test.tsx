import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LandingOverviewPage from "@/app/(site)/landing/page";
import ScraperOverviewPage from "@/app/(site)/scraper/page";
import TasksOverviewPage from "@/app/(site)/tasks/page";
import { DemoBar } from "@/components/project/DemoBar";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { codeUrl } from "@/lib/projects";
import { SITE } from "@/lib/site";
import { makeProject } from "../fixtures/projects";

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
