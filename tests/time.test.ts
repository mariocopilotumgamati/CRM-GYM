import assert from "node:assert/strict";
import test from "node:test";
import { guatemalaDayStart, recentLocalDays } from "../src/lib/time";

test("Guatemala day boundary does not follow UTC or host timezone", () => {
  assert.equal(guatemalaDayStart(new Date("2026-11-23T05:59:59Z")).toISOString(), "2026-11-22T06:00:00.000Z");
  assert.equal(guatemalaDayStart(new Date("2026-11-23T06:00:00Z")).toISOString(), "2026-11-23T06:00:00.000Z");
});

test("recent days cover seven consecutive local calendar days across a year boundary", () => {
  const days = recentLocalDays(new Date("2027-01-02T18:00:00Z"));
  assert.equal(days.length, 7);
  assert.equal(days[0].start.toISOString(), "2026-12-27T06:00:00.000Z");
  assert.equal(days[6].end.toISOString(), "2027-01-03T06:00:00.000Z");
  for (let i = 1; i < days.length; i++) assert.equal(days[i].start.getTime(), days[i - 1].end.getTime());
});
