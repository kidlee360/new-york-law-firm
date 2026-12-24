import assert from "node:assert/strict";
import { test } from "node:test";
import { reminderEmail, remindersFor, type OpenDeadline } from "../lib/reminders.ts";

const [ann, bo] = [{ id: "a", email: "ann@x.io" }, { id: "b", email: "bo@x.io" }];
const due = (due_date: string, staff = [ann]): OpenDeadline => ({ title: `Due ${due_date}`, due_date, case_id: "c1", case_number: "MAT-1", staff });
const wednesday = "2026-12-23", monday = "2026-12-28";
const who = (open: OpenDeadline[], today: string) => remindersFor(open, today).map((r) => r.id).join();

test("reminds 7, 3 and 1 days before, and on the day", () => {
  const days = (d: string) => who([due(d)], wednesday);
  assert.deepEqual(["2026-12-31", "2026-12-30", "2026-12-29", "2026-12-26", "2026-12-25", "2026-12-24", "2026-12-23"].map(days), ["", "a", "", "a", "", "a", "a"]);
});

test("overdue ones come up on Mondays only", () => {
  assert.equal(who([due("2026-05-10")], wednesday), "");
  assert.equal(who([due("2026-05-10")], monday), "a");
});

test("one email each, with everything within a week, and only their own cases", () => {
  const all = remindersFor([due("2026-12-24"), due("2026-12-28"), due("2026-05-10", [ann, bo]), due("2027-02-01")], wednesday);
  assert.equal(all.length, 1);
  assert.deepEqual(all[0].deadlines.map((d) => d.due_date), ["2026-12-24", "2026-12-28", "2026-05-10"]);
  assert.equal(who([due("2026-12-24", [{ id: "x", email: null } as never])], wednesday), "");
});

test("the email lists the most urgent first, with a link to each case", () => {
  const [r] = remindersFor([due("2026-12-24"), due("2026-05-10")], wednesday);
  const mail = reminderEmail(r, wednesday, "https://app");
  assert.equal(mail.subject, "1 deadline overdue");
  assert.ok(mail.text.indexOf("Overdue since May 10, 2026") < mail.text.indexOf("Due Dec 24, 2026"));
  assert.ok(mail.text.includes("https://app/admin/cases/c1"));
});
