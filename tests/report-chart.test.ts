import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReportChartData } from "../src/lib/report-chart";

test("report chart fills missing Guatemala days without mixing revenue and attendance", () => {
  const points = buildReportChartData(
    [{ day: "2026-12-01", amount: "12.50" }],
    [{ day: "2026-12-03", visits: 4, customers: 3 }],
    "2026-12-01",
    "2026-12-04",
    "all",
  );

  assert.deepEqual(points, [
    { day: "2026-12-01", amount: 12.5, visits: 0, customers: 0 },
    { day: "2026-12-02", amount: 0, visits: 0, customers: 0 },
    { day: "2026-12-03", amount: 0, visits: 4, customers: 3 },
    { day: "2026-12-04", amount: 0, visits: 0, customers: 0 },
  ]);
});

test("report chart window limits the visualization to the latest days", () => {
  const points = buildReportChartData(
    [{ day: "2026-12-01", amount: "1.00" }],
    [],
    "2026-12-01",
    "2026-12-10",
    7,
  );

  assert.equal(points.length, 7);
  assert.equal(points[0].day, "2026-12-04");
  assert.equal(points.at(-1)?.day, "2026-12-10");
  assert.equal(points[0].amount, 0);
});

test("report chart rejects intervals outside the validated report range", () => {
  assert.throws(
    () => buildReportChartData([], [], "2026-12-10", "2026-12-01"),
    RangeError,
  );
  assert.throws(
    () => buildReportChartData([], [], "2024-12-31", "2026-01-01"),
    RangeError,
  );
});
