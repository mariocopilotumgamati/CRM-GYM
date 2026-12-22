import test from "node:test";
import assert from "node:assert/strict";
import { membershipEnd, effectiveStatus, civilDate, planSchema } from "../src/lib/membership-rules";
test("inclusive membership dates handle leap years and day expiration", () => {
  assert.equal(membershipEnd("2028-02-28", 2).toISOString().slice(0, 10), "2028-02-29");
  assert.equal(membershipEnd("2026-12-31", 1).toISOString().slice(0, 10), "2026-12-31");
  assert.equal(effectiveStatus("ACTIVE", new Date("2026-12-31"), "2026-12-31"), "ACTIVE");
  assert.equal(effectiveStatus("ACTIVE", new Date("2026-12-31"), "2027-01-01"), "EXPIRED");
  assert.equal(effectiveStatus("PENDING", new Date("2026-12-31"), "2027-01-01"), "PENDING");
  assert.equal(civilDate.safeParse("2026-02-29").success, false);
});
test("plan validation refuses negative and fractional-cent amounts", () => {
  const plan = { name: "Test", durationDays: 30, isActive: true };
  assert.equal(planSchema.safeParse({ ...plan, price: "0.01" }).success, true);
  // Q 0 no se puede cobrar (FREE_MEMBERSHIP): el plan se rechaza al guardarlo.
  for (const price of ["1.001", "-1", "Infinity", "1e3", "0", "0.00"])
    assert.equal(planSchema.safeParse({ ...plan, price }).success, false);
});
