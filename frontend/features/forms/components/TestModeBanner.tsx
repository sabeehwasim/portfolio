/** Shown while no sheet or chat is connected, so nobody takes the stand-ins for the real thing. */
export function TestModeBanner() {
  return (
    <p
      role="note"
      className="flex items-start gap-2.5 rounded-[10px] border border-dw-ink/15 bg-dw-mark/45 px-4 py-3 text-[14px] leading-snug"
    >
      <svg viewBox="0 0 16 16" aria-hidden className="mt-[0.15em] size-4 shrink-0 fill-current">
        <path
          fillRule="evenodd"
          d="M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1Zm-.8 3.2h1.6v1.6H7.2V4.2Zm0 3h1.6v4.6H7.2V7.2Z"
        />
      </svg>
      <span>
        <strong className="font-bold">Test mode:</strong> no real sheet or chat is connected. Requests go to a stand-in
        sheet and chat that this server keeps in memory.
      </span>
    </p>
  );
}
