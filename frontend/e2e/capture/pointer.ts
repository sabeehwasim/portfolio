import type { Locator, Page } from "@playwright/test";

/**
 * Playwright's recordings have no pointer, so each demo video draws one: an arrow that follows the mouse, and a ring
 * that spreads from each click. It runs in the page (`context.addInitScript(drawPointer)`), so it can't use anything
 * from outside its own body. Both stay last in the page at the highest z-index, so they're drawn over anything else
 * that high, such as an extension's panel added to the page after them.
 */
export function drawPointer() {
  let x = -40;
  let y = -40;
  addEventListener(
    "mousemove",
    (event) => {
      x = event.clientX;
      y = event.clientY;
      let arrow = document.getElementById("capture-pointer");
      if (!arrow) {
        const svgNs = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNs, "svg");
        const path = document.createElementNS(svgNs, "path");
        const attributes = {
          d: "M2 2v17l4.6-4.3 3 6.8 3-1.3-3-6.7H16z",
          fill: "#111418",
          stroke: "#fff",
          "stroke-width": "1.6",
          "stroke-linejoin": "round",
        };
        for (const [name, value] of Object.entries(attributes)) path.setAttribute(name, value);
        for (const [name, value] of Object.entries({ width: "22", height: "24", viewBox: "0 0 22 24" })) {
          svg.setAttribute(name, value);
        }
        svg.append(path);
        arrow = document.createElement("div");
        arrow.id = "capture-pointer";
        arrow.append(svg);
        Object.assign(arrow.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none" });
      }
      if (document.documentElement.lastElementChild !== arrow) document.documentElement.append(arrow);
      arrow.style.transform = `translate(${x - 2}px, ${y - 2}px)`;
    },
    true,
  );
  addEventListener(
    "mousedown",
    () => {
      const ring = document.createElement("div");
      Object.assign(ring.style, {
        position: "fixed",
        left: `${x - 18}px`,
        top: `${y - 18}px`,
        width: "36px",
        height: "36px",
        borderRadius: "50%",
        border: "3px solid rgb(17 20 24 / 0.55)",
        boxShadow: "0 0 0 2px rgb(255 255 255 / 0.7)",
        zIndex: "2147483647",
        pointerEvents: "none",
      });
      // Under the arrow, over everything else.
      const arrow = document.getElementById("capture-pointer");
      document.documentElement.append(ring);
      if (arrow) document.documentElement.append(arrow);
      const spread = ring.animate(
        [
          { transform: "scale(0.3)", opacity: 0.8 },
          { transform: "scale(1.3)", opacity: 0 },
        ],
        { duration: 550, easing: "ease-out" },
      );
      spread.onfinish = () => ring.remove();
    },
    true,
  );
}

/** Glides the pointer to the middle of `target` and rests there a moment before clicking, as a person would. */
export async function press(page: Page, target: Locator) {
  await hover(page, target);
  await target.click();
}

/** Glides the pointer to the middle of `target` and rests there a moment, without clicking. */
export async function hover(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error("The control to point at has no box on the page.");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 20 });
  await page.waitForTimeout(220);
}
