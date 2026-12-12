"use client";

import {
  type ChangeEvent,
  type FocusEvent,
  type FormEvent,
  type ReactNode,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { type ReturnState, type SentValues, sendReturn } from "../actions";
import {
  CONDITIONS,
  ITEMS,
  ORDER_MAX_LENGTH,
  QUANTITIES,
  REASONS,
  type ReturnErrors,
  type ReturnField,
  WANTS,
  checkReturn,
  checkReturnField,
  tidyOrder,
} from "../request";
import { RowPanel } from "./RowPanel";

const FIELD_ORDER: ReturnField[] = ["order", "item", "quantity", "reason", "condition", "wants"];
const IDLE: ReturnState = { status: "idle" };
const NOTHING_SENT: SentValues = { order: "", item: "", quantity: "1", reason: "", condition: "", wants: "" };
const DEMO_PAGE = "/forms/demo";
const DEMO_LINE = "This is a demo: requests go into a practice sheet that's cleared every night.";

// A border that keeps 3.6:1 against the white panel; an error turns it red and thickens it without moving anything.
const FIELD =
  "mt-1.5 block w-full rounded-lg border border-dw-muted/75 bg-dw-surface px-3 py-2 text-base sm:text-[15px] aria-[invalid=true]:border-dw-danger aria-[invalid=true]:shadow-[inset_0_0_0_1px_var(--color-dw-danger)]";
const CHOICE =
  "flex cursor-pointer items-center gap-2.5 rounded-lg border border-dw-muted/75 bg-dw-surface px-3 py-2 has-[:checked]:border-dw-ink has-[:checked]:bg-dw-page has-[:checked]:shadow-[inset_0_0_0_1px_var(--color-dw-ink)]";

type Control = HTMLInputElement | HTMLSelectElement;

const noSubscription = () => () => {};

/** True once React runs in the browser. Until then the browser's own checks guard the form. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

function firstWithError(errors: ReturnErrors): ReturnField | undefined {
  return FIELD_ORDER.find((name) => errors[name]);
}

function focusField(form: HTMLFormElement | null, name: ReturnField | undefined) {
  if (name) form?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
}

/**
 * Dotwell's returns form. "Send another request" starts a fresh one: a new key remounts it empty, with focus on the
 * order number.
 */
export function ReturnsForm() {
  const [round, setRound] = useState(0);
  return <ReturnRound key={round} fresh={round > 0} onAgain={() => setRound((n) => n + 1)} />;
}

function ReturnRound({ fresh, onAgain }: { fresh: boolean; onAgain: () => void }) {
  const [state, formAction, pending] = useActionState(sendReturn, IDLE, DEMO_PAGE);
  // A refusal drawn on the server (the form posted before JavaScript ran, or without it) arrives as the first state:
  // its errors and the visitor's entries go straight into the form.
  const [errors, setErrors] = useState<ReturnErrors>(() => (state.status === "invalid" ? state.errors : {}));
  const [answered, setAnswered] = useState(state);
  const values = "values" in state ? state.values : NOTHING_SENT;
  const edited = useRef(new Set<ReturnField>());
  const formRef = useRef<HTMLFormElement>(null);
  const hydrated = useHydrated();

  // A refusal from the server's own check (a client that skipped the browser's) replaces the browser's errors.
  if (answered !== state) {
    setAnswered(state);
    if (state.status === "invalid") setErrors(state.errors);
  }

  useEffect(() => {
    if (state.status === "invalid") focusField(formRef.current, firstWithError(state.errors));
  }, [state]);

  useEffect(() => {
    if (fresh) focusField(formRef.current, "order");
  }, [fresh]);

  if (state.status === "saved") return <RowPanel saved={state} againHref={DEMO_PAGE} onAgain={onAgain} />;

  function setFieldError(name: ReturnField, message: string | null) {
    setErrors((current) => {
      if ((current[name] ?? null) === message) return current;
      const next = { ...current };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
  }

  // Nothing is checked while the visitor first types. Leaving a field they've changed checks it, and once it shows
  // an error every change checks it again, so the error goes as soon as it's fixed.
  function change(event: ChangeEvent<Control>) {
    const name = event.target.name as ReturnField;
    edited.current.add(name);
    if (errors[name]) setFieldError(name, checkReturnField(name, event.target.value));
  }

  function leave(event: FocusEvent<Control>) {
    const name = event.target.name as ReturnField;
    if (!edited.current.has(name)) return;
    const message = checkReturnField(name, event.target.value);
    setFieldError(name, message);
    // An order number that's right is shown in the shop's own form: "dw 10482" becomes "DW-10482".
    if (name === "order" && !message) event.target.value = tidyOrder(event.target.value);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    // The action runs in a transition instead of through the form's own submit, so a refusal never empties the
    // fields. Without JavaScript the form still posts to the same action.
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const checked = checkReturn(Object.fromEntries(FIELD_ORDER.map((name) => [name, data.get(name) ?? undefined])));
    if (!checked.ok) {
      flushSync(() => setErrors(checked.errors));
      focusField(form, firstWithError(checked.errors));
      return;
    }
    setErrors({});
    startTransition(() => formAction(data));
  }

  const refusal = state.status === "limited" || state.status === "closed" ? state.message : null;
  const errorId = (name: ReturnField) => (errors[name] ? `returns-${name}-error` : undefined);
  const invalid = (name: ReturnField) => (errors[name] ? true : undefined);
  const control = { onChange: change, onBlur: leave };

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={submit}
      noValidate={hydrated}
      className="grid max-w-2xl gap-6 rounded-[14px] border border-dw-line bg-dw-surface p-5 sm:p-7"
    >
      <div>
        <label htmlFor="returns-order" className="block font-semibold">
          Order number
        </label>
        <input
          id="returns-order"
          name="order"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          maxLength={ORDER_MAX_LENGTH}
          defaultValue={values.order}
          aria-invalid={invalid("order")}
          aria-describedby={["returns-order-hint", errorId("order")].filter(Boolean).join(" ")}
          {...control}
          className={`${FIELD} max-w-[15rem]`}
        />
        <p id="returns-order-hint" className="mt-1.5 text-[14px] text-dw-muted">
          It&apos;s on your order confirmation, like {keepTogether("DW-10482")}.
        </p>
        {errors.order && <ErrorText id="returns-order-error">{errors.order}</ErrorText>}
      </div>

      <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <div>
          <label htmlFor="returns-item" className="block font-semibold">
            Item
          </label>
          <select
            id="returns-item"
            name="item"
            required
            defaultValue={values.item}
            aria-invalid={invalid("item")}
            aria-describedby={errorId("item")}
            {...control}
            className={FIELD}
          >
            <option value="" disabled>
              Choose an item
            </option>
            {ITEMS.map(({ sku, label }) => (
              <option key={sku} value={sku}>
                {label}
              </option>
            ))}
          </select>
          {errors.item && <ErrorText id="returns-item-error">{errors.item}</ErrorText>}
        </div>
        <div>
          <label htmlFor="returns-quantity" className="block font-semibold">
            Quantity
          </label>
          <select
            id="returns-quantity"
            name="quantity"
            required
            defaultValue={values.quantity || "1"}
            aria-invalid={invalid("quantity")}
            aria-describedby={errorId("quantity")}
            {...control}
            className={FIELD}
          >
            {QUANTITIES.map((quantity) => (
              <option key={quantity} value={quantity}>
                {quantity}
              </option>
            ))}
          </select>
          {errors.quantity && <ErrorText id="returns-quantity-error">{errors.quantity}</ErrorText>}
        </div>
      </div>

      <div>
        <label htmlFor="returns-reason" className="block font-semibold">
          Reason
        </label>
        <select
          id="returns-reason"
          name="reason"
          required
          defaultValue={values.reason}
          aria-invalid={invalid("reason")}
          aria-describedby={errorId("reason")}
          {...control}
          className={`${FIELD} sm:max-w-[22rem]`}
        >
          <option value="" disabled>
            Choose a reason
          </option>
          {Object.entries(REASONS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {errors.reason && <ErrorText id="returns-reason-error">{errors.reason}</ErrorText>}
      </div>

      <Choices
        name="condition"
        legend="Condition"
        options={CONDITIONS}
        checked={values.condition}
        error={errors.condition}
        control={control}
      />
      <Choices
        name="wants"
        legend="You'd like"
        options={WANTS}
        checked={values.wants}
        error={errors.wants}
        control={control}
      />

      {/* Left empty by people; bots that fill every field get a normal answer and nothing is saved. */}
      <div aria-hidden className="sr-only">
        <label htmlFor="returns-website">Website</label>
        <input id="returns-website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      {refusal && (
        <p role="alert" className="flex items-start gap-2 font-semibold text-dw-danger">
          <AlertIcon />
          {refusal}
        </p>
      )}

      <div>
        <button
          type="submit"
          aria-disabled={pending || undefined}
          className="rounded-lg bg-dw-ink px-5 py-2.5 font-semibold text-white hover:bg-dw-ink/85 aria-disabled:cursor-progress aria-disabled:opacity-60"
        >
          {pending ? "Sending…" : "Send return request"}
        </button>
        <p className="mt-3 text-[14px] text-dw-muted">{DEMO_LINE}</p>
      </div>
    </form>
  );
}

function Choices({
  name,
  legend,
  options,
  checked,
  error,
  control,
}: {
  name: ReturnField;
  legend: string;
  options: Record<string, string>;
  checked: string;
  error: string | undefined;
  control: { onChange: (event: ChangeEvent<Control>) => void; onBlur: (event: FocusEvent<Control>) => void };
}) {
  const errorId = `returns-${name}-error`;
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="font-semibold">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2.5">
        {Object.entries(options).map(([value, label]) => (
          <label key={value} className={CHOICE}>
            <input
              type="radio"
              name={name}
              value={value}
              required
              defaultChecked={checked === value}
              {...control}
              className="size-[18px] shrink-0 accent-dw-ink"
            />
            {label}
          </label>
        ))}
      </div>
      {error && <ErrorText id={errorId}>{error}</ErrorText>}
    </fieldset>
  );
}

/** The example order number on one line: a phone would otherwise break it at its hyphen. */
function keepTogether(text: string): ReactNode {
  const example = "DW-10482";
  const at = text.indexOf(example);
  if (at === -1) return text;
  return (
    <>
      {text.slice(0, at)}
      <span className="whitespace-nowrap">{example}</span>
      {text.slice(at + example.length)}
    </>
  );
}

function ErrorText({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="mt-1.5 flex items-start gap-2 text-[14px] font-semibold text-dw-danger">
      <AlertIcon />
      <span>{keepTogether(children)}</span>
    </p>
  );
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="mt-[0.2em] size-4 shrink-0 fill-current">
      <path
        fillRule="evenodd"
        d="M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1Zm-.8 3.5h1.6v5H7.2v-5Zm0 6.4h1.6v1.6H7.2v-1.6Z"
      />
    </svg>
  );
}
