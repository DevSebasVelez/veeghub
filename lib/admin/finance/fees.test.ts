import { test } from "node:test";
import assert from "node:assert/strict";

import {
  activeInMonth,
  feeDuePeriods,
  feeMargin,
  feeTitle,
  monthlyCents,
} from "./fees";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

test("a fee is due from the start of its month, on its day", () => {
  const periods = feeDuePeriods(
    { dayOfMonth: 5, startDate: d("2026-12-01"), endDate: null },
    d("2026-12-01"),
  );
  assert.deepEqual(periods, [{ period: "2026-12", expenseDate: d("2026-12-05") }]);
});

test("a fee started long ago only backfills the last periods", () => {
  const periods = feeDuePeriods(
    { dayOfMonth: 10, startDate: d("2025-01-01"), endDate: null },
    d("2026-12-20"),
  );
  assert.deepEqual(
    periods.map((p) => p.period),
    ["2026-10", "2026-11", "2026-12"],
  );
});

test("a fee that ended creates nothing after its end", () => {
  const periods = feeDuePeriods(
    { dayOfMonth: 15, startDate: d("2026-10-01"), endDate: d("2026-11-20") },
    d("2026-12-20"),
  );
  assert.deepEqual(periods.map((p) => p.period), ["2026-10", "2026-11"]);
});

test("a start day after the billing day skips that first month", () => {
  const periods = feeDuePeriods(
    { dayOfMonth: 1, startDate: d("2026-12-10"), endDate: null },
    d("2026-12-20"),
  );
  assert.deepEqual(periods, []);
});

test("the same inputs give the same periods (idempotent keys)", () => {
  const fee = { dayOfMonth: 28, startDate: d("2026-11-01"), endDate: null };
  assert.deepEqual(feeDuePeriods(fee, d("2026-12-03")), feeDuePeriods(fee, d("2026-12-03")));
});

test("title uses the concept and the month in Spanish", () => {
  assert.equal(feeTitle(null, "2026-12"), "Fee mensual · Diciembre 2026");
  assert.equal(feeTitle("  Hosting y soporte ", "2027-01"), "Hosting y soporte · Enero 2027");
});

test("yearly services count one twelfth per month", () => {
  assert.equal(monthlyCents("20.00", "MONTHLY"), 2000);
  assert.equal(monthlyCents("120", "YEARLY"), 1000);
  assert.equal(monthlyCents("10", "YEARLY"), 83);
});

test("templates count in the months they run", () => {
  const dec = { from: d("2026-12-01"), to: d("2026-12-31") };
  assert.equal(activeInMonth({ startDate: d("2026-12-31"), endDate: null }, dec), true);
  assert.equal(activeInMonth({ startDate: d("2027-01-01"), endDate: null }, dec), false);
  assert.equal(activeInMonth({ startDate: d("2026-01-01"), endDate: d("2026-11-30") }, dec), false);
});

test("margin is fees minus infrastructure", () => {
  assert.deepEqual(feeMargin(12000, 5500), { marginCents: 6500, marginRate: 54.2 });
  assert.deepEqual(feeMargin(0, 5500), { marginCents: -5500, marginRate: null });
});
