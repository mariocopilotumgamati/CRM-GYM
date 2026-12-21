import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { prepareProductImage } from "../src/lib/security/product-image";
import { MAX_PRODUCT_IMAGE_BYTES } from "../src/lib/product-image";

test("product photo accepts bounded PNG, JPEG and WebP and shrinks it", async () => {
  const source = sharp({ create: { width: 1200, height: 800, channels: 3, background: "green" } });
  const result = await sharp(await prepareProductImage(await source.clone().png().toBuffer())).metadata();
  assert.deepEqual([result.format, result.width, result.height], ["png", 600, 400]);
  for (const format of ["jpeg", "webp"] as const) {
    const converted = await sharp(
      await prepareProductImage(await source.clone().toFormat(format).toBuffer()),
    ).metadata();
    assert.deepEqual([converted.format, converted.width], ["png", 600]);
  }
  await assert.rejects(prepareProductImage(await source.clone().gif().toBuffer()), { code: "FILE_TYPE" });
  await assert.rejects(prepareProductImage(Buffer.from("not an image")), { code: "FILE_TYPE" });
  for (const bytes of [new Uint8Array(), new Uint8Array(MAX_PRODUCT_IMAGE_BYTES + 1)])
    await assert.rejects(prepareProductImage(bytes), { code: "FILE_SIZE" });
});

test("evidence and customer photos convert WebP to JPEG and keep PNG/JPEG as they are", async () => {
  const { normalizeUploadImage } = await import("../src/lib/security/upload-image");
  const source = sharp({ create: { width: 64, height: 64, channels: 3, background: "blue" } });
  const webp = await normalizeUploadImage({ bytes: await source.clone().webp().toBuffer(), mimeType: "image/webp" });
  assert.equal(webp.mimeType, "image/jpeg");
  assert.deepEqual([webp.bytes[0], webp.bytes[1], webp.bytes[2]], [255, 216, 255]);
  const png = { bytes: new Uint8Array([1]), mimeType: "image/png" };
  assert.equal(await normalizeUploadImage(png), png);
  await assert.rejects(normalizeUploadImage({ bytes: new Uint8Array([1, 2]), mimeType: "image/webp" }), {
    code: "FILE_TYPE",
  });
});
