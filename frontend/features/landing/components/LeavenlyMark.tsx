/** Leavenly's mark: a lid with its light, over a rising curve. */
export function LeavenlyMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="9" className="fill-lv-rye" />
      <rect x="7" y="8" width="18" height="5" rx="2" className="fill-lv-flour" />
      <circle cx="21.5" cy="10.5" r="1.4" className="fill-lv-peak" />
      <path d="M7 25 C 12 25, 13 17, 16 17 S 21 22, 25 22" className="fill-none stroke-lv-peak" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
