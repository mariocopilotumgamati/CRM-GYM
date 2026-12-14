import assert from "node:assert/strict";
import test from "node:test";
import { delta, sparkPoints } from "../src/lib/trend";
import { previousPeriod } from "../src/lib/home-month";

test("delta compara contra el periodo anterior y no inventa porcentaje sin base", () => {
  assert.deepEqual(delta(114.2, 100), { text: "+14.2 %", direction: "up" });
  assert.deepEqual(delta(50, 100), { text: "−50 %", direction: "down" });
  assert.equal(delta(10, 0), null);
  assert.equal(delta(-50, -100)?.direction, "up");
});

test("previousPeriod usa los mismos días del mes anterior y el mes completo en meses pasados", () => {
  assert.deepEqual(previousPeriod("2026-12", "2026-12-14"), { from: "2026-11-01", to: "2026-11-14" });
  assert.deepEqual(previousPeriod("2026-03", "2026-03-31"), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(previousPeriod("2026-11", "2026-12-14"), { from: "2026-10-01", to: "2026-10-31" });
});

test("sparkPoints omite series planas", () => {
  assert.equal(sparkPoints([0, 0, 0], 60, 20), null);
  assert.equal(sparkPoints([0, 10], 60, 20), "0.0,19.0 60.0,1.0");
});
