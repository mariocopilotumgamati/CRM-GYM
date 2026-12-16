import assert from "node:assert/strict";
import { test } from "node:test";
import { monthDays, resolveMonth, shiftMonth } from "../src/lib/home-month";

test("home month rejects invalid or future values and crosses years", () => {
  for (const bad of [undefined, "2027-01", "2026-13", "2026-1", "1999-01", "x"])
    assert.equal(resolveMonth(bad, "2026-12-08"), "2026-12");
  assert.equal(resolveMonth("2026-02", "2026-12-08"), "2026-02");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2025-12", 1), "2026-01");
  assert.equal(monthDays("2028-02").length, 29);
});
