import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NotFound from "@/app/not-found";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";
import { SITE } from "@/lib/site";

function expectNoContactDetails(container: HTMLElement) {
  expect(container.textContent).not.toContain("@");
  for (const a of container.querySelectorAll("a")) {
    expect(a.getAttribute("href")).not.toMatch(/^(mailto|tel):/);
  }
}

describe("Nav", () => {
  it("links home, to the sections and to Upwork", () => {
    const { container } = render(<Nav />);
    const nav = within(container);
    expect(nav.getByRole("link", { name: "Sabeeh Wasim" })).toHaveAttribute("href", "/");
    expect(nav.getByRole("link", { name: "Projects" })).toHaveAttribute("href", "/#projects");
    expect(nav.getByRole("link", { name: "How I work" })).toHaveAttribute("href", "/#how-i-work");
    const hire = nav.getByRole("link", { name: "Hire me on Upwork" });
    expect(hire).toHaveAttribute("href", SITE.upworkUrl);
    expect(hire).toHaveAttribute("target", "_blank");
    expect(hire.getAttribute("rel")).toContain("noopener");
    expectNoContactDetails(container);
  });
});

describe("Footer", () => {
  it("shows the name and links to Upwork and GitHub", () => {
    const { container } = render(<Footer />);
    const footer = within(container);
    expect(footer.getByText("Sabeeh Wasim, full stack web developer")).toBeInTheDocument();
    expect(footer.getByRole("link", { name: "Hire me on Upwork" })).toHaveAttribute("href", SITE.upworkUrl);
    expect(footer.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", SITE.githubUrl);
    expectNoContactDetails(container);
  });
});

describe("NotFound", () => {
  it("explains the page is missing and links back", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the portfolio" })).toHaveAttribute("href", "/");
  });

  // Unmatched URLs and notFound() calls render the root 404 inside the root layout only,
  // so the page has to bring the site's chrome with it.
  it("keeps the site's nav and footer", () => {
    render(<NotFound />);
    expect(screen.getByRole("link", { name: "Sabeeh Wasim" })).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  });
});
