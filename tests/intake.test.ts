import assert from "node:assert/strict";
import { test } from "node:test";
import { estimate, findProblems, isBlank, readIntake, toAmount, toNewCase, type Intake } from "../lib/intake.ts";

const base = (extra: Partial<Intake> = {}, clientIncome = "40,000", spouseIncome = "$120,000"): Intake => {
  const d = readIntake({ client: { first_name: "Ann", last_name: "Lee" }, spouse: { first_name: "Bo", last_name: "Lee" } });
  d.client.annual_income = clientIncome;
  d.spouse.annual_income = spouseIncome;
  return { ...d, ...extra };
};
const kid = { full_name: "Kit Lee", dob: "2015-03-02", child_support_subject: true };

test("amounts accept $ and commas, and never guess", () => {
  assert.equal(toAmount("$120,000"), 120000);
  assert.equal(toAmount("0"), 0);
  assert.equal(toAmount(" "), null);
  assert.ok(Number.isNaN(toAmount("120k")));
  assert.ok(Number.isNaN(toAmount("-5")));
});

test("damaged or old drafts still open", () => {
  for (const bad of [null, "x", [], { client: 5, children: "no", assets: [null], step: "gone", grounds: 1 }]) {
    const d = readIntake(bad);
    assert.equal(d.step, "client");
    assert.equal(d.client.first_name, "");
  }
  assert.ok(isBlank({ ...readIntake({}), step: "review" }));
  assert.ok(!isBlank(base()));
  assert.deepEqual(readIntake(JSON.parse(JSON.stringify(base({ children: [kid] })))), base({ children: [kid] }));
});

test("the higher earner pays maintenance, whichever side they are on", () => {
  assert.deepEqual(estimate(base())!.maintenance, { from: "spouse", annual: 24000, monthly: 2000, note: undefined });
  assert.equal(estimate(base({}, "120000", "40000"))!.maintenance.from, "client");
  assert.equal(estimate(base({}, "", "120000")), null);
});

test("the lower maintenance formula applies only if the payor also pays child support", () => {
  assert.equal(estimate(base({ children: [kid], children_live_with: "client" }))!.maintenance.annual, 14000);
  assert.equal(estimate(base({ children: [kid], children_live_with: "spouse" }))!.maintenance.annual, 24000);
  assert.equal(estimate(base({ children: [kid] })), null);
});

test("child support is paid by the parent the children don't live with", () => {
  const withClient = estimate(base({ children: [kid], children_live_with: "client" }))!.childSupport!;
  assert.equal(withClient.from, "spouse");
  // 17% of 147,760 (both incomes less 7.65%), three quarters of it from the spouse
  assert.equal(Math.round(withClient.annual), 18839);
  const adult = { ...kid, child_support_subject: false };
  assert.equal(estimate(base({ children: [adult], children_live_with: "client" }))!.childSupport, null);
});

test("problems point to the right step", () => {
  assert.deepEqual(findProblems(base()), []);
  const steps = (d: Intake) => findProblems(d, "2026-12-24").map((p) => p.step);
  assert.deepEqual(steps(readIntake({})), ["client", "spouse"]);
  assert.deepEqual(steps(base({ children: [kid] })), ["children"]);
  assert.deepEqual(steps(base({ children: [{ ...kid, dob: "2027-01-01" }], children_live_with: "client" })), ["children"]);
  assert.deepEqual(steps(base({}, "lots")), ["finances"]);
});

test("the saved case matches what was entered", () => {
  const c = toNewCase(base({ children: [kid], children_live_with: "client", assets: [
    { asset_type: "vehicle", description: "Car", estimated_value: "5,000" },
    { asset_type: "other", description: "", estimated_value: "" },
  ] }));
  assert.equal(c.custodial_income, 40000);
  assert.equal(c.non_custodial_income, 120000);
  assert.equal(c.children_count, 1);
  assert.equal(c.child_support_guideline, 18839.4); // whole cents: the case page rejects more decimals
  assert.equal(c.children[0].lives_with, "client");
  assert.deepEqual(c.assets, [{ asset_type: "vehicle", description: "Car", estimated_value: 5000 }]);
  const none = toNewCase(base({}, "", ""));
  assert.equal(none.maintenance_guideline, null);
  assert.equal(none.client.annual_income, null);
});
