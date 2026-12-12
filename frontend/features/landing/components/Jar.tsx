import { useId } from "react";

// The jar's inside runs from y = 52 to 248. The starter is 70 px deep at the rubber band (1×), so at 2.6× it
// nearly reaches the lid.
const FLOOR = 248;
const BAND_DEPTH = 70;
const MOST = 2.6;

// Bubbles in the starter, drawn once at the jar's fullest; the starter's surface hides the ones above it.
const BUBBLES = [
  [52, 236, 4], [74, 222, 2.5], [96, 240, 3], [121, 228, 5], [146, 238, 3], [61, 204, 3.5], [108, 210, 2.5],
  [138, 200, 4], [82, 186, 5], [125, 176, 3], [55, 166, 2.5], [150, 160, 3.5], [98, 150, 4], [70, 132, 3],
  [132, 128, 5], [112, 104, 3], [58, 96, 4], [146, 88, 2.5], [86, 78, 3.5],
] as const;

/**
 * A jar of starter with a rubber band where it started and the lid on top. `rise` moves the starter's surface; the
 * lid's light turns peak yellow once `peaked`. With `glide`, a change of level eases into place (CSS, so a visitor
 * who asks for less motion gets the jump instead).
 */
export function Jar({ rise, peaked, glide }: { rise: number; peaked: boolean; glide: boolean }) {
  const clip = useId();
  const drop = (MOST - rise) * BAND_DEPTH;
  const surface = FLOOR - MOST * BAND_DEPTH;
  return (
    <svg
      viewBox="0 0 200 264"
      role="img"
      aria-label={`A jar of starter at ${rise.toFixed(1)} times its starting height`}
      className="h-auto w-full"
    >
      <defs>
        <clipPath id={clip}>
          <rect x="33" y="52" width="134" height="196" rx="19" />
        </clipPath>
      </defs>
      <rect x="30" y="49" width="140" height="202" rx="22" className="fill-white/55 stroke-lv-rye" strokeWidth="3" />
      <g clipPath={`url(#${clip})`}>
        <g
          style={{ transform: `translateY(${drop}px)` }}
          className={glide ? "motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-out" : undefined}
        >
          <path
            d={`M30 ${surface + 6} Q 65 ${surface - 4} 100 ${surface + 2} T 170 ${surface + 4} V 300 H 30 Z`}
            className="fill-lv-starter stroke-lv-rye/40"
            strokeWidth="1.5"
          />
          {BUBBLES.map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} className="fill-none stroke-lv-rye/35" strokeWidth="1.2" />
          ))}
        </g>
      </g>
      <rect x="26" y={FLOOR - BAND_DEPTH - 3} width="148" height="6" rx="3" className="fill-[#8a5a3b]" />
      <rect x="36" y="20" width="128" height="32" rx="9" className="fill-lv-rye" />
      <rect x="44" y="47" width="112" height="5" rx="2" className="fill-lv-rye/70" />
      <circle cx="146" cy="36" r="5" className={peaked ? "fill-lv-peak" : "fill-[#6b5a4c]"} />
    </svg>
  );
}
