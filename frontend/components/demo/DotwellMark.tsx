/** Dotwell's logo: an ink square holding the yellow dot. Decorative, so the name beside it does the talking. */
export function DotwellMark() {
  return (
    <span aria-hidden="true" className="grid size-7 place-items-center rounded-[7px] bg-dw-ink">
      <span className="size-[9px] rounded-full bg-dw-mark" />
    </span>
  );
}
