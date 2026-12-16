import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { encryptFile, decryptFile } from "../scripts/secure-backup";
import { connection, sslEnvironment } from "../scripts/backup-database";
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

test("cloud backup only reads remotely: restore stays local, TLS is required and port 6543 is rejected", () => {
  const remote = "postgresql://user:x@db.example.test:5432/postgres";
  assert.throws(() => connection(remote), /localhost/);
  assert.equal(connection(remote, { cloud: true }).database, "postgres");
  assert.throws(() => connection(remote.replace("5432", "6543"), { cloud: true }), /5432/);
  assert.deepEqual(sslEnvironment(remote, undefined), { PGSSLMODE: "require" });
  assert.deepEqual(sslEnvironment(remote, "root.crt"), { PGSSLMODE: "verify-full", PGSSLROOTCERT: "root.crt" });
  assert.deepEqual(sslEnvironment("postgresql://u:x@127.0.0.1:5432/mastergym", "root.crt"), {});
});
