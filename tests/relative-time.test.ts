import assert from "node:assert/strict";
import test from "node:test";
import { relativeTime } from "../src/lib/relative-time";

test("relativeTime expresa minutos, horas y días en español", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  assert.equal(relativeTime("2026-12-14T11:59:40Z", now), "ahora");
  assert.match(relativeTime("2026-12-14T10:00:00Z", now), /hace 2 h/);
  assert.equal(relativeTime("2026-12-13T12:00:00Z", now), "ayer");
});
