import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateServiceDeadline, formatDay } from "../lib/dates.ts";
import { calculateNYChildSupport } from "../utils/childSupport2026.ts";
import { calculateMaintenance } from "../utils/nyCalculations2026.ts";

test("service deadline is 120 days after filing, in any time zone", () => {
  assert.equal(calculateServiceDeadline("2026-01-10"), "2026-05-10");
  assert.equal(calculateServiceDeadline("2026-08-01"), "2026-11-29");
  assert.equal(calculateServiceDeadline(""), "");
  assert.equal(formatDay("2026-05-10"), "May 10, 2026");
});

test("maintenance uses the lower formula only when child support is paid", () => {
  // 20% x 120,000 - 25% x 40,000 = 14,000; 40% x 160,000 - 40,000 = 24,000
  assert.equal(calculateMaintenance(120000, 40000, true).annual, 14000);
  // 30% x 120,000 - 20% x 40,000 = 28,000; 40% x 160,000 - 40,000 = 24,000
  assert.equal(calculateMaintenance(120000, 40000, false).annual, 24000);
  assert.equal(calculateMaintenance(120000, 40000, false).monthly, 2000);
  assert.equal(calculateMaintenance(50000, 90000, false).annual, 0);
});

test("child support is zero, not NaN, with no income or no children", () => {
  assert.equal(calculateNYChildSupport(0, 0, 1).annual, 0);
  assert.equal(calculateNYChildSupport(50000, 50000, 0).annual, 0);
});
