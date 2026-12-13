"use client";

import { saveStaffAction } from "../actions";
import type { Span } from "../slots";
import { STAFF_COLOUR_NAMES, STAFF_COLOURS } from "../staff-colours";
import { ActionForm, draftChecked, draftValue, FieldLabel, FieldProblem, problemProps, type SettingsAction } from "./ActionForm";
import { draftWeek, HoursEditor } from "./HoursEditor";
import { field } from "./styles";

export type StaffFormValues = {
  id: number;
  name: string;
  title: string;
  colour: string;
  serviceIds: number[];
  hours: (Span | null)[];
};

export type ServiceChoice = { id: number; name: string; hidden: boolean };

/** Add a stylist, or edit one: name, title, calendar colour, services, and their week. */
export function StaffForm({
  member,
  blank,
  services,
  action = saveStaffAction,
}: {
  member: StaffFormValues | null;
  /** A new stylist's starting values: an unused colour and the studio's hours. */
  blank: StaffFormValues;
  services: ServiceChoice[];
  action?: SettingsAction;
}) {
  const saved = member ?? blank;
  return (
    <ActionForm
      action={action}
      submitLabel={member ? "Save stylist" : "Add stylist"}
      pendingLabel="Saving…"
      after="/booking/demo/settings/staff"
    >
      {({ draft, problem }) => (
        <div className="space-y-6">
          {member && <input type="hidden" name="id" value={member.id} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="staff-name">Name</FieldLabel>
              <input
                id="staff-name"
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
              <FieldLabel htmlFor="staff-title">Title</FieldLabel>
              <input
                id="staff-title"
                name="title"
                maxLength={40}
                autoComplete="off"
                defaultValue={draftValue(draft, "title", saved.title)}
                className={field}
                {...problemProps("title", problem)}
              />
              <FieldProblem name="title" problem={problem} />
            </div>
          </div>
          <fieldset>
            <legend className="mb-1.5 font-semibold">Calendar colour</legend>
            <div className="flex flex-wrap gap-2">
              {STAFF_COLOUR_NAMES.map((colour) => {
                const tone = STAFF_COLOURS[colour];
                return (
                  <label
                    key={colour}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 ring-1 ring-fl-line has-[:checked]:bg-fl-fern-soft has-[:checked]:font-bold has-[:checked]:ring-2 has-[:checked]:ring-fl-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fl-ink"
                  >
                    <input
                      type="radio"
                      name="colour"
                      value={colour}
                      defaultChecked={draftValue(draft, "colour", saved.colour) === colour}
                      className="sr-only"
                    />
                    <span aria-hidden="true" className="size-3.5 rounded-full" style={{ background: tone.solid }} />
                    {tone.label}
                  </label>
                );
              })}
            </div>
            <FieldProblem name="colour" problem={problem} />
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 font-semibold">Services they do</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {services.map((service) => (
                <label key={service.id} className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    name="serviceId"
                    value={service.id}
                    defaultChecked={draftChecked(draft, "serviceId", String(service.id), saved.serviceIds.includes(service.id))}
                    className="size-4 accent-fl-fern"
                  />
                  <span>{service.hidden ? `${service.name} (hidden)` : service.name}</span>
                </label>
              ))}
            </div>
            <FieldProblem name="serviceIds" problem={problem} />
          </fieldset>
          <fieldset>
            <legend className="mb-1 font-semibold">Their week</legend>
            <p className="mb-2 text-[14px] text-fl-muted">
              Customers can book them only when both they and the studio are working.
            </p>
            <HoursEditor kind="stylist" hours={draftWeek(draft, "stylist", saved.hours)} error={problem} />
          </fieldset>
        </div>
      )}
    </ActionForm>
  );
}
