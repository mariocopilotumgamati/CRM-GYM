import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { preparePng } from "../src/lib/security/product-image";
import { MAX_PRODUCT_IMAGE_BYTES } from "../src/lib/product-image";

test("product photo accepts only bounded PNG and shrinks it", async () => {
  const source = sharp({ create: { width: 1200, height: 800, channels: 3, background: "green" } });
  const result = await sharp(await preparePng(await source.clone().png().toBuffer())).metadata();
  assert.deepEqual([result.format, result.width, result.height], ["png", 600, 400]);
  await assert.rejects(preparePng(await source.clone().jpeg().toBuffer()), { code: "FILE_TYPE" });
  await assert.rejects(preparePng(Buffer.from("not an image")), { code: "FILE_TYPE" });
  for (const bytes of [new Uint8Array(), new Uint8Array(MAX_PRODUCT_IMAGE_BYTES + 1)])
    await assert.rejects(preparePng(bytes), { code: "FILE_SIZE" });
});
