import assert from "node:assert/strict";
import test from "node:test";
import { formatMoney } from "../src/lib/format";

test("formatMoney agrupa miles y fija dos decimales sin coma flotante", () => {
  assert.equal(formatMoney("0"), "Q 0.00");
  assert.equal(formatMoney("150.5"), "Q 150.50");
  assert.equal(formatMoney("1234.5"), "Q 1,234.50");
  assert.equal(formatMoney("1234567.89"), "Q 1,234,567.89");
  assert.equal(formatMoney("-12.35"), "Q -12.35");
  assert.equal(formatMoney("-0.001"), "Q 0.00");
  assert.equal(formatMoney("0.285"), "Q 0.29");
  assert.equal(formatMoney("999.999"), "Q 1,000.00");
  assert.equal(formatMoney(12), "Q 12.00");
  assert.equal(formatMoney(null), "Q 0.00");
  assert.equal(formatMoney("90071992547409.93"), "Q 90,071,992,547,409.93");
});
