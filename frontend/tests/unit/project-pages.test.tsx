import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
