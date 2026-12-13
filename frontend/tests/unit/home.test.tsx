import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Hero } from "@/components/home/Hero";
import { HeroWindows } from "@/components/home/HeroWindows";
import { HomeContent } from "@/components/home/HomeContent";
import { HowIWork } from "@/components/home/HowIWork";
import { ProblemsSection } from "@/components/home/ProblemsSection";
import { SmallerTools } from "@/components/home/SmallerTools";
import { NotPublicTag } from "@/components/project/NotPublicTag";
import { projectsInGroup } from "@/lib/projects";
import { SITE } from "@/lib/site";
import { fixtureProjects, makeProject } from "../fixtures/projects";

const HEADLINE = "I build web apps, dashboards and automation tools for small businesses.";

describe("Hero", () => {
  it("shows the approved copy and the Upwork link", () => {
    render(<Hero mainProjects={[]} hasProjects />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(HEADLINE);
    expect(screen.getByText("Every project on this page is a working demo. Open one and try it.")).toBeInTheDocument();
    expect(screen.getByText("Demos use fictional businesses and sample data.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Hire me on Upwork" })).toHaveAttribute("href", SITE.upworkUrl);
  });

  it("offers 'Try a demo' only when there are projects to try", () => {
    const { unmount } = render(<Hero mainProjects={[]} hasProjects />);
    expect(screen.getByRole("link", { name: "Try a demo" })).toHaveAttribute("href", "#projects");
    unmount();
    render(<Hero mainProjects={[]} hasProjects={false} />);
    expect(screen.queryByRole("link", { name: "Try a demo" })).toBeNull();
  });
});

describe("HeroWindows", () => {
  it("renders nothing when no project has a screenshot", () => {
    const { container } = render(<HeroWindows projects={[makeProject({ slug: "a" })]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders a window per screenshot, linking to the demo", () => {
    render(<HeroWindows projects={[makeProject({ slug: "a", title: "Alpha", screenshot: "/media/a.png" })]} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/a/demo");
    expect(within(link).getByAltText("Screenshot of Alpha")).toBeInTheDocument();
    expect(within(link).getByText("/a")).toBeInTheDocument();
  });

  it("shows the three live main projects' windows on the live site: dashboard, invoices and booking", () => {
    render(<HeroWindows projects={projectsInGroup("main", "production")} />);
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/dashboard/demo",
      "/invoices/demo",
      "/booking/demo",
    ]);
    expect(screen.getByAltText("Screenshot of Booking system")).toBeInTheDocument();
  });

  it("shows at most three windows", () => {
    const four = ["a", "b", "c", "d"].map((slug) => makeProject({ slug, screenshot: `/media/${slug}.png` }));
    render(<HeroWindows projects={four} />);
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });
});

describe("ProblemsSection", () => {
  it("renders nothing without projects", () => {
    const { container } = render(<ProblemsSection projects={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("a project without a problem line shows no empty quotes", () => {
    render(<ProblemsSection projects={[makeProject({ slug: "quiet", group: "main", title: "Quiet project" })]} />);
    expect(screen.getByRole("link", { name: "Quiet project" })).toBeInTheDocument();
    expect(screen.queryByText(/[“”]/)).toBeNull();
  });

  it("shows each problem with its fix and action", () => {
    render(<ProblemsSection projects={[fixtureProjects[0]]} />);
    expect(screen.getByRole("heading", { name: "Everyday problems, working fixes" })).toBeInTheDocument();
    expect(
      screen.getByText("The main projects, each starting from something a business owner might say."),
    ).toBeInTheDocument();
    expect(screen.getByText("“Live problem.”")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Title of main-live" })).toHaveAttribute("href", "/main-live");
    expect(screen.getByRole("link", { name: "Try it" })).toHaveAttribute("href", "/main-live/demo");
  });
});

describe("SmallerTools", () => {
  it("renders nothing without projects", () => {
    const { container } = render(<SmallerTools projects={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lists each tool with its summary, tech and action", () => {
    const tool = makeProject({ slug: "scraper", title: "Web scraper", tech: ["Python", "Excel"], actionLabel: "Run it" });
    render(<SmallerTools projects={[tool]} />);
    expect(screen.getByRole("heading", { name: "Smaller tools" })).toBeInTheDocument();
    expect(screen.getByText("Quick projects that match common one-off jobs.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Web scraper" })).toHaveAttribute("href", "/scraper");
    expect(screen.getByText("Summary of scraper.")).toBeInTheDocument();
    expect(screen.getByText("Python, Excel")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Run it" })).toHaveAttribute("href", "/scraper/demo");
  });
});

describe("HowIWork", () => {
  it("lists the three working habits", () => {
    const { container } = render(<HowIWork />);
    expect(container.querySelector("#how-i-work")).not.toBeNull();
    for (const [title, text] of [
      ["Written updates", "Short progress notes while I work, so you always know where things stand."],
      ["Small jobs welcome", "Fixes, one-off scripts and urgent changes, not just big builds."],
      ["You test it first", "You get a working link to try before the job is marked done."],
    ]) {
      expect(screen.getByText(title)).toBeInTheDocument();
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });
});

describe("NotPublicTag", () => {
  it("marks hidden projects only", () => {
    const { unmount } = render(<NotPublicTag project={makeProject({ slug: "h", status: "hidden" })} />);
    expect(screen.getByText("Not public yet")).toBeInTheDocument();
    unmount();
    const { container } = render(<NotPublicTag project={makeProject({ slug: "l", status: "live" })} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("HomeContent", () => {
  it("shows only the hero in production when nothing is live", () => {
    const allHidden = fixtureProjects.map((p) => ({ ...p, status: "hidden" as const }));
    render(<HomeContent env="production" projects={allHidden} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(HEADLINE);
    expect(screen.queryByRole("link", { name: "Try a demo" })).toBeNull();
    expect(screen.queryByText("Everyday problems, working fixes")).toBeNull();
    expect(screen.queryByText("Smaller tools")).toBeNull();
    expect(screen.queryByText("Not public yet")).toBeNull();
  });

  it("anchors #projects on the problems section when it renders", () => {
    const { container } = render(<HomeContent env="preview" projects={fixtureProjects} />);
    const anchor = container.querySelector("#projects");
    expect(anchor).not.toBeNull();
    expect(within(anchor as HTMLElement).getByText("Everyday problems, working fixes")).toBeInTheDocument();
    expect(container.querySelectorAll("#projects")).toHaveLength(1);
  });

  it("anchors #projects on the smaller tools when no main project is visible", () => {
    const { container } = render(<HomeContent env="production" projects={[fixtureProjects[2]]} />);
    const anchor = container.querySelector("#projects");
    expect(within(anchor as HTMLElement).getByText("Smaller tools")).toBeInTheDocument();
  });

  it("tags hidden projects on previews", () => {
    render(<HomeContent env="preview" projects={fixtureProjects} />);
    expect(screen.getAllByText("Not public yet")).toHaveLength(2);
  });
});
