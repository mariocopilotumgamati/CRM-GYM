import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";
import {
  brandForeground,
  brandSchema,
  brandVariables,
  contrastOnWhite,
  MAX_LOGO_BYTES,
  readableBrand,
} from "../src/lib/gym-brand";
import { validateLogo } from "../src/lib/security/logo";

test("brand validates name, hex color, version and request key", () => {
  const data = { name: " Gym ", primaryColor: "#abcdef", version: 1, requestKey: randomUUID() };
  assert.equal(brandSchema.parse(data).name, "Gym");
  assert.equal(brandSchema.parse(data).primaryColor, "#ABCDEF");
  for (const bad of [
    { name: " " },
    { name: "a".repeat(121) },
    { primaryColor: "red" },
    { primaryColor: "#fff;" },
    { version: 0 },
    { version: 1.5 },
    { requestKey: "invalid" },
  ]) {
    assert.equal(brandSchema.safeParse({ ...data, ...bad }).success, false);
  }
  assert.equal(brandForeground("#FFFFFF"), "#000000");
  assert.equal(brandForeground("#000000"), "#FFFFFF");
});

test("logo decodes PNG/JPEG/WebP and rejects spoofed, corrupt, oversized or empty content", async () => {
  for (const format of ["png", "jpeg", "webp"] as const) {
    const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } })
      .toFormat(format)
      .toBuffer();
    await validateLogo({ bytes, mimeType: `image/${format}` });
    await assert.rejects(validateLogo({ bytes, mimeType: format === "png" ? "image/webp" : "image/png" }), {
      code: "FILE_TYPE",
    });
    await assert.rejects(validateLogo({ bytes: bytes.subarray(0, 20), mimeType: `image/${format}` }), {
      code: "FILE_TYPE",
    });
  }
  for (const bytes of [new Uint8Array(), new Uint8Array(MAX_LOGO_BYTES + 1)]) {
    await assert.rejects(validateLogo({ bytes, mimeType: "image/png" }), { code: "FILE_SIZE" });
  }
  await assert.rejects(
    validateLogo({
      bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'),
      mimeType: "image/png",
    }),
    { code: "FILE_TYPE" },
  );
  const huge = await sharp({ create: { width: 4097, height: 4096, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  await assert.rejects(validateLogo({ bytes: huge, mimeType: "image/png" }), { code: "FILE_TYPE" });
});

test("brand colour stays readable on light surfaces", () => {
  for (const unusable of ["#FFFFFF", "#F4F5F7", "#E0E0E0"]) {
    assert.equal(readableBrand(unusable), null);
    assert.equal(brandVariables(unusable), null);
  }
  assert.equal(readableBrand("#1d4ed8"), "#1D4ED8");
  for (const pale of ["#FFFF00", "#7DD3FC", "#F9A8D4", "#10B981", "#C0C040", "#999999"]) {
    const shade = readableBrand(pale)!;
    assert.ok(contrastOnWhite(shade) >= 4.8, `${pale} -> ${shade}`);
  }
  assert.equal(brandVariables("#FFFF00")!["--accent"], `light-dark(${readableBrand("#FFFF00")}, #FFFF00)`);
  assert.equal(brandVariables("#2255AA")!["--accent"], "#2255AA");
  // Negro y gris casi negro no tiñen la interfaz: se conserva el acento de la paleta.
  for (const dark of ["#000000", "#111111", "#1A1A1A"]) assert.equal(brandVariables(dark), null, dark);
  assert.notEqual(brandVariables("#0A2A66"), null);
  assert.equal(brandVariables(null), null);
});
