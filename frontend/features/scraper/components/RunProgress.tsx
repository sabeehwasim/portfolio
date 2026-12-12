/**
 * How far the run has got, in words, with a bar that only repeats them. The words aren't announced: the polite status
 * says each finished page instead. Under reduced motion the bar jumps rather than slides (the site-wide rule).
 */
export function RunProgress({ line, done }: { line: string; done: number }) {
  const width = `${Math.round(Math.min(Math.max(done, 0), 1) * 100)}%`;
  return (
    <div>
      <p className="text-sm font-bold">{line}</p>
      <div aria-hidden="true" className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink/10">
        <div className="h-full rounded-full bg-action transition-[width] duration-300 ease-out" style={{ width }} />
      </div>
    </div>
  );
}
