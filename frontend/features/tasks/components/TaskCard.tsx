"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type Card, LABELS, type LabelId, PEOPLE, dueStatus } from "../board";
import { dueText } from "../dates";

/** Each label's dot, beside its name: the colour repeats the word and never replaces it. */
const LABEL_DOTS: Record<LabelId, string> = {
  shop: "bg-dw-mark shadow-[inset_0_0_0_1px_rgb(17_20_24/0.45)]",
  website: "bg-dw-link",
  wholesale: "bg-dw-ok",
  marketing: "bg-dw-ink",
};

const DUE_CHIPS = {
  overdue: "bg-dw-danger/10 font-semibold text-dw-danger",
  today: "bg-dw-mark font-semibold",
  soon: "border border-dw-line text-dw-muted",
  later: "border border-dw-line text-dw-muted",
} as const;

/** Six dots: the handle that moves a card or a column. */
export function GripIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="currentColor">
      <circle cx="6" cy="4" r="1.25" />
      <circle cx="10" cy="4" r="1.25" />
      <circle cx="6" cy="8" r="1.25" />
      <circle cx="10" cy="8" r="1.25" />
      <circle cx="6" cy="12" r="1.25" />
      <circle cx="10" cy="12" r="1.25" />
    </svg>
  );
}

/** What a card shows under its title: its label, whether it has notes, when it's due and who has it. */
function CardDetails({ card, today }: { card: Card; today: string }) {
  const person = card.person ? PEOPLE[card.person] : null;
  const due = card.due ? dueStatus(card.due, today) : null;
  if (!card.label && !card.notes && !card.due && !person) return null;
  return (
    <div className="mt-2.5 flex items-end gap-2 text-[12px]">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {card.label && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-dw-line py-0.5 pr-2 pl-1.5 font-semibold">
            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${LABEL_DOTS[card.label]}`} />
            {LABELS[card.label]}
          </span>
        )}
        {card.due && due && (
          <span className={`rounded-full px-2 py-0.5 whitespace-nowrap ${DUE_CHIPS[due]}`}>{dueText(card.due, today)}</span>
        )}
        {card.notes && (
          <span title="Has notes" className="text-dw-muted">
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M3 4.5h10M3 8h10M3 11.5h6" />
            </svg>
            <span className="sr-only">Has notes</span>
          </span>
        )}
      </div>
      {person && (
        <span
          title={person.name}
          className="grid size-6 shrink-0 place-items-center rounded-full bg-dw-ink text-[10px] font-bold text-white"
        >
          <span aria-hidden="true">{person.initials}</span>
          <span className="sr-only">{person.name}</span>
        </span>
      )}
    </div>
  );
}

const CARD = "rounded-[10px] border border-dw-line bg-dw-surface p-3 shadow-[0_1px_2px_rgb(17_20_24/0.06)]";
const TITLE = "min-w-0 flex-1 text-left text-[14px] leading-snug font-semibold [overflow-wrap:anywhere]";
const HANDLE = "-mt-1 -mr-1.5 grid size-7 shrink-0 place-items-center rounded-md text-dw-muted";

/**
 * A card on the board. A mouse can drag it from anywhere and a finger after a short press; the keyboard picks it
 * up from its handle. Its title opens it, and so does a click anywhere else on it.
 */
export function TaskCard({
  card,
  columnId,
  today,
  dropDisabled,
  onOpen,
}: {
  card: Card;
  columnId: string;
  today: string;
  dropDisabled: boolean;
  onOpen: (cardId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: "card", columnId },
    disabled: { droppable: dropDisabled },
    attributes: { roleDescription: "drag handle" },
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
      onClick={(event) => {
        if (!(event.target as Element).closest("button")) onOpen(card.id);
      }}
      className={`${CARD} cursor-grab hover:border-dw-ink/35 ${isDragging ? "border-dashed border-dw-ink/30 bg-transparent shadow-none *:invisible" : ""}`}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          data-open-card={card.id}
          aria-haspopup="dialog"
          onClick={() => onOpen(card.id)}
          className={`${TITLE} rounded-sm hover:underline hover:decoration-dw-ink/40 hover:underline-offset-2`}
        >
          {card.title}
        </button>
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          aria-label={`Move ${card.title}`}
          data-drag-handle=""
          className={`${HANDLE} cursor-grab touch-none hover:bg-dw-page hover:text-dw-ink`}
        >
          <GripIcon />
        </button>
      </div>
      <CardDetails card={card} today={today} />
    </li>
  );
}

/**
 * The card that follows the pointer while it's dragged, tilted a little so it reads as lifted. Inside a dragged
 * column it lies flat.
 */
export function CardOverlay({ card, today, tilt = true }: { card: Card; today: string; tilt?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`${CARD} ${tilt ? "h-full rotate-2 cursor-grabbing shadow-[0_12px_32px_rgb(17_20_24/0.18)]" : ""}`}
    >
      <div className="flex items-start gap-2">
        <p className={TITLE}>{card.title}</p>
        <span className={HANDLE}>
          <GripIcon />
        </span>
      </div>
      <CardDetails card={card} today={today} />
    </div>
  );
}
