import assert from "node:assert/strict";
import { test } from "node:test";
import { barcodeSchema, generateProductBarcode } from "../src/lib/product-barcode";
import { barcodeLabel } from "../src/lib/barcode-label";

test("optional barcode preserves leading zeros, case and SKU-independent generated codes", () => {
  assert.equal(barcodeSchema.parse(" 000123Ab "), "000123Ab");
  assert.equal(barcodeSchema.parse(""), null);
  assert.equal(barcodeSchema.parse(undefined), undefined);
  for (const value of ["a".repeat(61), "A\nB", "código"]) {
    assert.equal(barcodeSchema.safeParse(value).success, false);
  }
  const generated = Array.from({ length: 100 }, () => generateProductBarcode());
  assert.equal(new Set(generated).size, 100);
  for (const code of generated) assert.match(code, /^MG[0-9A-F]{20}$/);
});
test("print labels render Code128 with quiet zones for generated and externally supplied codes", () => {
  for (const code of [generateProductBarcode(), "0001234567890", "ABC-123", 'A<&"B']) {
    const label = barcodeLabel(code);
    assert.ok(label.width > 0 && label.height > 0);
    const svg = Buffer.from(label.src.split(",")[1], "base64").toString();
    assert.match(svg, /<svg /);
    assert.match(svg, /<path /);
    assert.doesNotMatch(svg, /<script|<foreignObject/);
  }
  assert.throws(() => barcodeLabel(""));
});
