import { LeavenlyMark } from "./LeavenlyMark";
import { COLUMN } from "./styles";

export function SiteFooter() {
  return (
    <footer className="border-t border-lv-rye/20">
      <div className={`${COLUMN} flex items-center gap-3 py-8 text-[15px]`}>
        <LeavenlyMark className="size-6 shrink-0" />
        <p>Leavenly is a fictional product, made for this portfolio demo.</p>
      </div>
    </footer>
  );
}
