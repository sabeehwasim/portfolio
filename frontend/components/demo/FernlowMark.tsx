/** Fernlow's logo: a fern frond on a fern-green tile. Decorative, so the name beside it does the talking. */
export function FernlowMark() {
  return (
    <span aria-hidden="true" className="grid size-7 place-items-center rounded-[8px] bg-fl-fern">
      <svg viewBox="0 0 16 16" className="size-[18px]" fill="none" stroke="white" strokeWidth="1.4" strokeLinecap="round">
        <path d="M5 14.5C6.5 10 8.5 6 12 2" />
        <path d="M6.2 11.6 3.6 10.9M7.3 9.4 4.6 8.2M8.6 7.3 6.3 5.6M10 5.3l-1.4-2.3M6.9 12 9.6 12M8 9.8l2.8.2M9.3 7.6l2.6-.4M10.6 5.6l2.2-.9" />
      </svg>
    </span>
  );
}
