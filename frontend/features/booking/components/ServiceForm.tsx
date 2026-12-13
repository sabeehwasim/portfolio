"use client";

import Link from "next/link";
import { saveServiceAction } from "../actions";
import { CATEGORIES } from "../data/studio";
import { formatDuration } from "../time";
import { ActionForm, draftChecked, draftValue, FieldLabel, FieldProblem, problemProps, type SettingsAction } from "./ActionForm";
import { field, outlineButton } from "./styles";

export type ServiceFormValues = {
  id: number;
  name: string;
  category: string;
  description: string;
  durationMinutes: number;
  priceCents: number;
  hidden: boolean;
  staffIds: number[];
};

export type StylistChoice = { id: number; name: string; active: boolean };

const LENGTHS = Array.from({ length: 240 / 15 }, (_, i) => (i + 1) * 15);

/** Add a service, or edit one: name, category, length, price, description, who offers it, and Hidden. */
export function ServiceForm({
  service,
  stylists,
  action = saveServiceAction,
}: {
  service: ServiceFormValues | null;
  stylists: StylistChoice[];
  action?: SettingsAction;
}) {
  const saved = service ?? {
    id: 0,
    name: "",
    category: CATEGORIES[0],
    description: "",
    durationMinutes: 60,
    priceCents: 0,
    hidden: false,
    staffIds: [],
  };
  return (
    <ActionForm
      action={action}
      submitLabel={service ? "Save service" : "Add service"}
      pendingLabel="Saving…"
      after="/booking/demo/settings"
    >
      {({ draft, problem }) => (
        <div className="space-y-5">
          {service && <input type="hidden" name="id" value={service.id} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="service-name">Name</FieldLabel>
              <input
                id="service-name"
                name="name"
                maxLength={40}
                autoComplete="off"
                defaultValue={draftValue(draft, "name", saved.name)}
                className={field}
                {...problemProps("name", problem)}
              />
              <FieldProblem name="name" problem={problem} />
            </div>
            <div>
              <FieldLabel htmlFor="service-category">Category</FieldLabel>
              <select
                id="service-category"
                name="category"
                defaultValue={draftValue(draft, "category", saved.category)}
                className={field}
                {...problemProps("category", problem)}
              >
                {CATEGORIES.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
              <FieldProblem name="category" problem={problem} />
            </div>
            <div>
              <FieldLabel htmlFor="service-length">Length</FieldLabel>
              <select
                id="service-length"
                name="durationMinutes"
                defaultValue={draftValue(draft, "durationMinutes", String(saved.durationMinutes))}
                className={field}
                {...problemProps("durationMinutes", problem)}
              >
                {LENGTHS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {formatDuration(minutes)}
                  </option>
                ))}
              </select>
              <FieldProblem name="durationMinutes" problem={problem} />
            </div>
            <div>
              <FieldLabel htmlFor="service-price" note="(whole dollars)">
                Price
              </FieldLabel>
              <input
                id="service-price"
                name="priceDollars"
                inputMode="numeric"
                defaultValue={draftValue(draft, "priceDollars", String(Math.round(saved.priceCents / 100)))}
                className={field}
                {...problemProps("priceDollars", problem)}
              />
              <FieldProblem name="priceDollars" problem={problem} />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="service-description" note="(optional, up to 120 characters)">
              Description
            </FieldLabel>
            <textarea
              id="service-description"
              name="description"
              rows={2}
              maxLength={120}
              defaultValue={draftValue(draft, "description", saved.description)}
              className={field}
              {...problemProps("description", problem)}
            />
            <FieldProblem name="description" problem={problem} />
          </div>
          <fieldset>
            <legend className="mb-1.5 font-semibold">Stylists who offer it</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {stylists.map((stylist) => (
                <label key={stylist.id} className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    name="staffId"
                    value={stylist.id}
                    defaultChecked={draftChecked(draft, "staffId", String(stylist.id), saved.staffIds.includes(stylist.id))}
                    className="size-4 accent-fl-fern"
                  />
                  <span>{stylist.active ? stylist.name : `${stylist.name} (inactive)`}</span>
                </label>
              ))}
            </div>
            <FieldProblem name="staffIds" problem={problem} />
          </fieldset>
          <label className="flex items-start gap-2.5">
            <input
              type="checkbox"
              name="hidden"
              defaultChecked={draft ? draft.get("hidden") === "on" : saved.hidden}
              className="mt-1 size-4 accent-fl-fern"
            />
            <span>
              <span className="font-semibold">Hide from customers</span>
              <span className="block text-[14px] text-fl-muted">
                Services are hidden, never deleted, so past bookings keep their service.
              </span>
            </span>
          </label>
          <Link href="/booking/demo/settings" className={`${outlineButton} sr-only focus:not-sr-only`}>
            Back to services
          </Link>
        </div>
      )}
    </ActionForm>
  );
}
