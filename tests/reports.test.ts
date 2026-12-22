import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, reportFilters } from "../src/lib/report-filters";
import { reportRange } from "../src/services/reports";

test("report filters reject malformed method, page and oversized searches", () => {
  for (const input of [
    { method: "CARD" },
    { page: "0" },
    { page: "1.5" },
    { page: "Infinity" },
    { q: "x".repeat(101) },
  ])
    assert.throws(() => reportFilters(input));
  assert.equal(reportFilters({ q: "  Ana  ", page: "2" }).q, "Ana");
  assert.equal(reportFilters().page, 1);
});
test("report dates use Guatemala midnight and reject invalid ranges", () => {
  const range = reportRange("2026-11-27", "2026-11-27");
  assert.equal(range.gte.toISOString(), "2026-11-27T06:00:00.000Z");
  assert.equal(range.lt.toISOString(), "2026-11-28T06:00:00.000Z");
  for (const dates of [
    ["2026-02-30", "2026-03-01"],
    ["2026-11-28", "2026-11-27"],
    ["2024-01-01", "2026-01-01"],
  ])
    assert.throws(() => reportRange(dates[0], dates[1]));
});
test("CSV escapes quotes, separators and formula injection", () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  for (const value of ["=1+1", "+cmd", "@SUM(A1)", "-10+cmd", "-A1", " -10.00", "\t=HYPERLINK()", "\r=1"])
    assert.equal(csvCell(value), `"'${value}"`);
  // Reintegros negativos siguen siendo números para que las sumas de la hoja los incluyan.
  for (const value of ["-150.00", "-0.50", "350.00", "12"]) assert.equal(csvCell(value), `"${value}"`);
});
