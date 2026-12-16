import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { accessInput, CARD_PREFIX, cardPayload, QR_PREFIX, qrPayload } from "../src/lib/access";

test("generated QR is optically decodable and contains only an opaque random identifier", () => {
  const payload = QR_PREFIX + randomBytes(32).toString("base64url");
  const symbol = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const scale = 8,
    margin = 4,
    width = (symbol.modules.size + margin * 2) * scale;
  const rgba = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const col = Math.floor(x / scale) - margin,
        row = Math.floor(y / scale) - margin;
      if (
        col >= 0 &&
        row >= 0 &&
        col < symbol.modules.size &&
        row < symbol.modules.size &&
        symbol.modules.get(row, col)
      ) {
        const pixel = (y * width + x) * 4;
        rgba[pixel] = rgba[pixel + 1] = rgba[pixel + 2] = 0;
      }
    }
  assert.equal(jsQR(rgba, width, width)?.data, payload);
  assert.equal(qrPayload.safeParse(payload).success, true);
  for (const value of ["", "https://example.com", "MG1:123", "MG1:" + "!".repeat(43)])
    assert.equal(qrPayload.safeParse(value).success, false);
});
test("access validation requires a request id and a meaningful exception reason", () => {
  const input = { source: "MANUAL", value: "MG-123", requestKey: "00000000-0000-4000-8000-000000000001" };
  assert.equal(accessInput.safeParse(input).success, true);
  assert.equal(
    accessInput.safeParse({ ...input, source: "CARD", value: `${CARD_PREFIX}${randomBytes(32).toString("base64url")}` })
      .success,
    true,
  );
  assert.equal(accessInput.safeParse({ ...input, override: true, reason: "ok" }).success, false);
  assert.equal(accessInput.safeParse({ ...input, requestKey: "invalid" }).success, false);
});

test("card credentials accept only opaque random credential payloads", () => {
  const credential = `${CARD_PREFIX}${randomBytes(32).toString("base64url")}`;
  assert.equal(cardPayload.safeParse(credential).success, true);
  for (const value of ["", "12345678", `${CARD_PREFIX}${"x".repeat(42)}`, `${CARD_PREFIX}${"x".repeat(44)}`]) {
    assert.equal(cardPayload.safeParse(value).success, false);
  }
});
