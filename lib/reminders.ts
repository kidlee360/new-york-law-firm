import { dueText, type Deadline } from "./case.ts";
import { addDays } from "./dates.ts";

// Who should be reminded of what. Plain functions, so they can be tested alone.

type Person = { id: string; email: string | null };
export type OpenDeadline = Pick<Deadline, "title" | "due_date"> & { case_id: string; case_number: string | null; staff: Person[] };
export type Reminder = Person & { email: string; deadlines: OpenDeadline[] };

const REMIND_AT = [7, 3, 1, 0]; // days before it's due

/** Overdue ones come up every Monday, so they aren't forgotten and aren't daily noise. */
function isReminderDay(due: string, today: string) {
  if (due < today) return new Date(`${today}T00:00:00Z`).getUTCDay() === 1;
  return REMIND_AT.some((days) => addDays(today, days) === due);
}

/** One email per person, on days when at least one of their deadlines calls for it. It lists everything overdue or due within a week. */
export function remindersFor(open: OpenDeadline[], today: string): Reminder[] {
  const people = new Map<string, Reminder>();
  const inAWeek = addDays(today, 7);
  for (const deadline of open) {
    if (deadline.due_date > inAWeek) continue;
    for (const { id, email } of deadline.staff) {
      if (!email) continue;
      const entry = people.get(id) ?? { id, email, deadlines: [] };
      entry.deadlines.push(deadline);
      people.set(id, entry);
    }
  }
  return [...people.values()].filter((p) => p.deadlines.some((d) => isReminderDay(d.due_date, today)));
}

/** Names no one, because email isn't a safe place for case details. */
export function reminderEmail({ email, deadlines }: Reminder, today: string, site: string) {
  const list = [...deadlines].sort((a, b) => a.due_date.localeCompare(b.due_date));
  const overdue = list.filter((d) => d.due_date < today).length;
  const count = (n: number) => `${n} deadline${n === 1 ? "" : "s"}`;
  return {
    to: email,
    subject: overdue ? `${count(overdue)} overdue` : `${count(list.length)} coming up`,
    text: [
      "Deadlines on your cases that are overdue or due within a week:",
      ...list.map((d) => `${dueText(d.due_date, today)}: ${d.title}\nCase ${d.case_number ?? ""}: ${site}/admin/cases/${d.case_id}`),
      "Once one is dealt with, mark it complete on the case and it won't be mentioned again.",
    ].join("\n\n"),
  };
}
