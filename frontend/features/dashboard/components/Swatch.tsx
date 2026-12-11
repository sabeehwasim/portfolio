/**
 * A product's colour as a small paper sample. Decorative: the product's name is always beside it or read out
 * with it.
 */
export function Swatch({ colour, size = "small" }: { colour: string; size?: "small" | "large" }) {
  const shape =
    size === "small"
      ? "h-[18px] w-3.5 rounded-[2px] shadow-[inset_-3px_0_0_rgb(0_0_0/0.14)]"
      : "h-[26px] w-5 rounded-[3px] shadow-[inset_-4px_0_0_rgb(0_0_0/0.14)]";
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 outline-1 -outline-offset-1 outline-black/10 ${shape}`}
      style={{ backgroundColor: colour }}
    />
  );
}
