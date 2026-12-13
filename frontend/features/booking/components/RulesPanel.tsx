import { panel } from "./styles";

const RULES = [
  "Times start on the quarter hour.",
  "An appointment fits inside the studio's hours and the stylist's, on a day neither is off, without overlapping " +
    "the stylist's other appointments. Cancelled ones free their time.",
  "Customers book from 2 hours to 28 days ahead.",
  "Customers can change or cancel online until 2 hours before the start.",
  "Staff can move an appointment to any free time from now to 60 days ahead, and cancel it until it starts.",
  "“Anyone available” gives the booking to the free stylist with the fewest appointments that day.",
  "Changing hours, days off or services never removes a booking: the calendar keeps showing it so it can be moved.",
];

/** The booking rules in plain words. They are fixed in code; the settings change what they apply to. */
export function RulesPanel() {
  return (
    <aside aria-labelledby="rules-heading" className={`${panel} h-fit p-5`}>
      <h2 id="rules-heading" className="font-bold">
        Booking rules
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] marker:text-fl-fern">
        {RULES.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </aside>
  );
}
