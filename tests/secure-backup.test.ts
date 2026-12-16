import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { encryptFile, decryptFile } from "../scripts/secure-backup";
test("encrypted backup authenticates content and rejects wrong keys and tampering", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mastergym-crypto-test-"));
  try {
    const input = path.join(root, "in"),
      encrypted = path.join(root, "enc"),
      output = path.join(root, "out"),
      key = randomBytes(32);
    const data = randomBytes(65536);
    await writeFile(input, data);
    await encryptFile(input, encrypted, key);
    assert.equal((await readFile(encrypted)).includes(data), false);
    await decryptFile(encrypted, output, key);
    assert.deepEqual(await readFile(output), data);
    await rm(output);
    await assert.rejects(decryptFile(encrypted, output, randomBytes(32)));
    const bytes = await readFile(encrypted);
    bytes[25] ^= 1;
    await writeFile(encrypted, bytes);
    await assert.rejects(decryptFile(encrypted, output, key));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
