import assert from "node:assert/strict";
import { test } from "node:test";
import { figuresOf, nextSteps, sidesOf, type CaseRow, type Deadline, type Party } from "../lib/case.ts";
import { findProblems, readIntake, toNewCase } from "../lib/intake.ts";

const person = (extra: Partial<Party>): Party => ({
  id: "1", is_client: true, role: "plaintiff", user_id: null, first_name: "Ann", last_name: "Lee", email: null, phone: null,
  address_line_1: null, address_line_2: null, city: null, state: null, zip_code: null, annual_income: null, ...extra,
});
const make = (extra: Partial<CaseRow> = {}, role: "plaintiff" | "defendant" = "plaintiff"): CaseRow => ({
  id: "c", case_number: "M", status: "intake", grounds: "170.7", created_at: "", date_filed: null, court_index_number: null,
  date_served: null, service_method: null, maintenance_guideline: null, child_support_guideline: null,
  custodial_income: null, non_custodial_income: null, children_count: 0, children: [],
  parties: [person({ role }), person({ id: "2", is_client: false, first_name: "Bo", role: role === "plaintiff" ? "defendant" : "plaintiff" })],
  ...extra,
});
const none = { deadlines: [] as Deadline[], assigned: 1, assets: 0, expenses: 0 };
const today = "2026-03-01";
const deadline = (kind: Deadline["kind"], due_date: string, completed = false): Deadline => ({ id: kind, title: kind, due_date, completed, kind });

test("the caption follows the client's side", () => {
  assert.equal(sidesOf(make().parties).plaintiff?.first_name, "Ann");
  assert.equal(sidesOf(make({}, "defendant").parties).plaintiff?.first_name, "Bo");
  assert.equal(sidesOf([]).client, undefined);
});

test("each side gets its own next steps", () => {
  const labels = (c: CaseRow) => nextSteps(c, none, today).map((t) => t.label);
  assert.ok(labels(make()).includes("Serve the defendant and enter the date"));
  assert.ok(!labels(make()).includes("Respond to the summons"));
  assert.ok(labels(make({}, "defendant")).includes("Respond to the summons"));
  assert.ok(!labels(make({}, "defendant")).includes("Serve the defendant and enter the date"));
  assert.ok(labels(make({ parties: [] })).length > 0);
});

test("a deadline within two weeks, or missed, comes first", () => {
  const first = (due: string) => nextSteps(make({}, "defendant"), { ...none, deadlines: [deadline("response", due)] }, today)[0];
  assert.equal(first("2026-02-20").label, "Respond to the summons");
  assert.equal(first("2026-03-15").due, "2026-03-15");
  assert.equal(first("2026-03-16").label, "Assign someone to the case");
  const done = nextSteps(make(), { ...none, deadlines: [deadline("response", "2026-02-20", true)] }, today);
  assert.equal(done.find((t) => t.label.startsWith("Check for"))!.done, true);
});

test("service marked complete without a date asks only for the date", () => {
  const tasks = nextSteps(make({ date_filed: "2026-01-01" }), { ...none, deadlines: [deadline("service", "2026-05-01", true)] }, today);
  assert.ok(tasks.some((t) => t.label === "Enter the date the defendant was served" && !t.done));
});

test("estimates use what is on the case, and old cases keep their totals", () => {
  const c = make();
  c.parties[0].annual_income = 40000; c.parties[1].annual_income = 120000;
  c.children = [{ id: "k", full_name: "Kit", dob: "2015-03-02", current_custody_status: "client", child_support_subject: true }];
  const f = figuresOf(c);
  assert.equal(f.estimates!.maintenance.annual, 14000);
  assert.equal(Math.round(f.estimates!.childSupport!.annual), 18839);
  assert.deepEqual(f.worksheet, { custodial_income: 40000, non_custodial_income: 120000, children_count: 1 });
  const old = figuresOf(make({ custodial_income: 1, non_custodial_income: 2, children_count: 3 }));
  assert.deepEqual(old.worksheet, { custodial_income: 1, non_custodial_income: 2, children_count: 3 });
  assert.equal(old.estimates, null);
});

test("intake: service details only count for a defendant", () => {
  const d = readIntake({ client: { first_name: "A", last_name: "B" }, spouse: { first_name: "C", last_name: "D" }, date_filed: "2026-03-10", date_served: "2026-03-01" });
  assert.equal(d.client_role, "plaintiff"); // drafts saved before this choice existed
  assert.deepEqual(findProblems(d), []);
  assert.equal(toNewCase(d).date_served, "");
  d.client_role = "defendant";
  assert.equal(findProblems(d)[0].step, "filing");
  d.date_served = "2026-03-12";
  assert.deepEqual([findProblems(d).length, toNewCase(d).date_served, toNewCase(d).service_method], [0, "2026-03-12", "in_state"]);
});
