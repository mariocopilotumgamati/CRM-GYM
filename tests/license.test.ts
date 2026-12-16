import { test } from "node:test";
import assert from "node:assert/strict";
import { gymAvailable, licenseDaysLeft } from "../src/lib/license";
test("licenses preserve legacy gyms and reject suspension and exact expiration", () => {
  const now = new Date("2026-11-30T06:00:00Z");
  assert.equal(gymAvailable({ isActive: true }, now), true);
  assert.equal(gymAvailable({ isActive: false }, now), false);
  assert.equal(gymAvailable({ isActive: true, licenseUntil: now }, now), false);
  assert.equal(gymAvailable({ isActive: true, licenseUntil: new Date(now.getTime() + 1) }, now), true);
});

test("licencia: días restantes para avisar al administrador", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  assert.equal(licenseDaysLeft(null, now), null);
  assert.equal(licenseDaysLeft(new Date("2026-12-09T06:00:00Z"), now), 1);
  assert.equal(licenseDaysLeft(new Date("2026-12-01T06:00:00Z"), now), 0);
});
