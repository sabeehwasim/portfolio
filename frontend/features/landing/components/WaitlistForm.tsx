"use client";

import {
  type ChangeEvent,
  type FocusEvent,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { type SentValues, type WaitlistState, joinWaitlist } from "../actions";
import {
  BAKES,
  type FieldErrors,
  type FieldName,
  JARS,
  SIGNUP_LIMITS,
  type SignupReceipt,
  checkField,
  checkSignup,
} from "../signup";
import { BUTTON } from "./styles";

const DEMO_LINE = "This is a demo: no email is sent, and sign-ups are deleted within a day.";
const CLOSED = "The waitlist isn't taking sign-ups right now. Try again later.";
const FIELD_ORDER: FieldName[] = ["firstName", "email", "jar", "bakes", "note"];
const IDLE: WaitlistState = { status: "idle" };
const NOTHING_SENT: SentValues = { firstName: "", email: "", jar: "", bakes: "", note: "" };

// Without JavaScript the form posts to its own address, so the page that answers is never the one "Sign up someone
// else" links to: a link differing only after the # would just scroll the answer instead of loading a fresh form.
const FRESH_FORM = "/landing/demo#waitlist";
const POSTED_FORM = "/landing/demo?sent#waitlist";

// A white field with a border that keeps 3.9:1 against it; an error thickens the border without moving anything.
const CONTROL =
  "block w-full rounded-xl border border-lv-rye/60 bg-white px-4 py-3 text-lv-rye aria-[invalid=true]:border-lv-error aria-[invalid=true]:shadow-[inset_0_0_0_1px_var(--color-lv-error)]";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const noSubscription = () => () => {};

/** True once React runs in the browser. Until then the browser's own checks guard the form. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

function firstWithError(errors: FieldErrors): FieldName | undefined {
  return FIELD_ORDER.find((name) => errors[name]);
}

function focusField(form: HTMLFormElement | null, name: FieldName | undefined) {
  if (name) form?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
}

function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined;
}

/**
 * The waitlist form. "Sign up someone else" starts a fresh one: a new key remounts it empty, with focus on the first
 * field.
 */
export function WaitlistForm() {
  const [round, setRound] = useState(0);
  return <WaitlistRound key={round} fresh={round > 0} onAgain={() => setRound((n) => n + 1)} />;
}

function WaitlistRound({ fresh, onAgain }: { fresh: boolean; onAgain: () => void }) {
  const [state, formAction, pending] = useActionState(joinWaitlist, IDLE, POSTED_FORM);
  // A refusal drawn on the server (the form posted before JavaScript ran, or without it) arrives as the first state:
  // its errors and the visitor's entries go straight into the form.
  const [errors, setErrors] = useState<FieldErrors>(() => (state.status === "invalid" ? state.errors : {}));
  const [answered, setAnswered] = useState(state);
  const values = "values" in state ? state.values : NOTHING_SENT;
  const [noteLength, setNoteLength] = useState(values.note.length);
  const edited = useRef(new Set<FieldName>());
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
    if (fresh) focusField(formRef.current, "firstName");
  }, [fresh]);

  if (state.status === "saved") return <Saved receipt={state.receipt} again={state.again} onAgain={onAgain} />;

  function setFieldError(name: FieldName, message: string | null) {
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
    const name = event.target.name as FieldName;
    edited.current.add(name);
    if (name === "note") setNoteLength(event.target.value.length);
    if (errors[name]) setFieldError(name, checkField(name, event.target.value));
  }

  function leave(event: FocusEvent<Control>) {
    const name = event.target.name as FieldName;
    if (edited.current.has(name)) setFieldError(name, checkField(name, event.target.value));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    // The action runs in a transition instead of through the form's own submit, so a refusal never empties the
    // fields. Without JavaScript the form still posts to the same action.
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const checked = checkSignup(Object.fromEntries(FIELD_ORDER.map((name) => [name, data.get(name) ?? undefined])));
    if (!checked.ok) {
      flushSync(() => setErrors(checked.errors));
      focusField(form, firstWithError(checked.errors));
      return;
    }
    setErrors({});
    startTransition(() => formAction(data));
  }

  const refusal = state.status === "limited" ? state.message : state.status === "closed" ? CLOSED : null;
  const errorId = (name: FieldName) => (errors[name] ? `waitlist-${name}-error` : undefined);
  const left = SIGNUP_LIMITS.note - noteLength;

  return (
    <form ref={formRef} action={formAction} onSubmit={submit} noValidate={hydrated} className="grid gap-6">
      <div>
        <label htmlFor="waitlist-firstName" className="font-semibold">
          First name
        </label>
        <input
          id="waitlist-firstName"
          name="firstName"
          type="text"
          autoComplete="given-name"
          defaultValue={values.firstName}
          required
          maxLength={SIGNUP_LIMITS.firstName}
          aria-invalid={errors.firstName ? true : undefined}
          aria-describedby={errorId("firstName")}
          onChange={change}
          onBlur={leave}
          className={`mt-2 ${CONTROL}`}
        />
        {errors.firstName && <ErrorText id="waitlist-firstName-error">{errors.firstName}</ErrorText>}
      </div>

      <div>
        <label htmlFor="waitlist-email" className="font-semibold">
          Email
        </label>
        <input
          id="waitlist-email"
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          defaultValue={values.email}
          required
          maxLength={SIGNUP_LIMITS.email}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errorId("email")}
          onChange={change}
          onBlur={leave}
          className={`mt-2 ${CONTROL}`}
        />
        {errors.email && <ErrorText id="waitlist-email-error">{errors.email}</ErrorText>}
      </div>

      <div>
        <label htmlFor="waitlist-jar" className="font-semibold">
          Your jar
        </label>
        <div className="relative mt-2">
          <select
            id="waitlist-jar"
            name="jar"
            required
            defaultValue={values.jar}
            aria-invalid={errors.jar ? true : undefined}
            aria-describedby={errorId("jar")}
            onChange={change}
            onBlur={leave}
            className={`${CONTROL} appearance-none pr-11`}
          >
            <option value="" disabled>
              Choose your jar
            </option>
            {Object.entries(JARS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <svg
            viewBox="0 0 16 16"
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 fill-none stroke-current"
          >
            <path d="m3.5 6 4.5 4.5L12.5 6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        {errors.jar && <ErrorText id="waitlist-jar-error">{errors.jar}</ErrorText>}
      </div>

      <fieldset aria-describedby={errorId("bakes")}>
        <legend className="font-semibold">How often do you bake?</legend>
        <div className="mt-3 grid gap-3">
          {Object.entries(BAKES).map(([value, label]) => (
            <label key={value} className="flex w-fit cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="bakes"
                value={value}
                defaultChecked={values.bakes === value}
                required
                onChange={change}
                onBlur={leave}
                className="size-5 shrink-0 accent-lv-linen"
              />
              {label}
            </label>
          ))}
        </div>
        {errors.bakes && <ErrorText id="waitlist-bakes-error">{errors.bakes}</ErrorText>}
      </fieldset>

      <div>
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="waitlist-note" className="font-semibold">
            {"Anything you'd like it to do?"}
          </label>
          <span id="waitlist-note-optional" className="text-[15px] text-lv-rye/75">
            Optional
          </span>
        </div>
        <textarea
          id="waitlist-note"
          name="note"
          rows={3}
          maxLength={SIGNUP_LIMITS.note}
          defaultValue={values.note}
          aria-invalid={errors.note ? true : undefined}
          aria-describedby={describedBy("waitlist-note-optional", "waitlist-note-count", errorId("note"))}
          onChange={change}
          onBlur={leave}
          className={`mt-2 ${CONTROL} resize-y`}
        />
        <p id="waitlist-note-count" className="mt-2 text-[15px] text-lv-rye/75 tabular-nums">
          {left} {left === 1 ? "character" : "characters"} left
        </p>
        {errors.note && <ErrorText id="waitlist-note-error">{errors.note}</ErrorText>}
      </div>

      {/* Left empty by people; bots that fill every field get a normal answer and nothing is saved. */}
      <div aria-hidden className="sr-only">
        <label htmlFor="waitlist-website">Website</label>
        <input id="waitlist-website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      {refusal && (
        <p role="alert" className="flex items-start gap-2 font-medium text-lv-error">
          <AlertIcon />
          {refusal}
        </p>
      )}

      <div>
        <button
          type="submit"
          aria-disabled={pending || undefined}
          className={`${BUTTON} inline-flex h-12 px-7 aria-disabled:cursor-progress`}
        >
          {pending ? "Joining…" : "Join the waitlist"}
        </button>
        <p className="mt-3 text-[15px] text-lv-rye/75">{DEMO_LINE}</p>
      </div>
    </form>
  );
}

function Saved({ receipt, again, onAgain }: { receipt: SignupReceipt; again: boolean; onAgain: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  // A plain click starts a fresh form in place; without JavaScript, or with a modified click, the link loads one.
  function startOver(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onAgain();
  }

  return (
    <div>
      <h3 ref={heading} tabIndex={-1} className="font-lv-display text-[28px] leading-tight text-balance">
        {again ? `You're already on the list, ${receipt.firstName}.` : `You're on the list, ${receipt.firstName}.`}
      </h3>
      <dl className="mt-5 grid gap-2">
        <Row term="Your jar">{JARS[receipt.jar]}</Row>
        <Row term="You bake">{BAKES[receipt.bakes]}</Row>
        <Row term="Email">{receipt.emailMasked}</Row>
        {receipt.note && <Row term="Your note">{receipt.note}</Row>}
      </dl>
      <p className="mt-5 text-[15px] text-lv-rye/75">{DEMO_LINE}</p>
      <a
        href={FRESH_FORM}
        onClick={startOver}
        className="mt-5 inline-block font-semibold text-lv-linen underline underline-offset-4 hover:decoration-2"
      >
        Sign up someone else
      </a>
    </div>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
      <dt className="text-lv-rye/75">{term}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

function ErrorText({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-2 flex items-start gap-2 text-[15px] font-medium text-lv-error">
      <AlertIcon />
      {children}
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
