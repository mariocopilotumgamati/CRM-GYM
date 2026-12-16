import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, verifyPassword, DUMMY_PASSWORD_HASH } from "../src/lib/security/password";
import { createSessionToken, hashSessionToken, isSessionToken } from "../src/lib/auth/tokens";
import { loginSchema, newPasswordSchema } from "../src/lib/auth/validation";
import { hasRole, tenantScope, type AuthContext } from "../src/lib/auth/types";
import { assertSameOrigin } from "../src/lib/security/origin";
import { publicError } from "../src/lib/errors";

test("scrypt hashes use unique salts and verify only the correct password", async () => {
  const password = "Test-only correct horse 29!";
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword("incorrect password", first), false);
  assert.equal(await verifyPassword(password, DUMMY_PASSWORD_HASH), false);
});

test("corrupt hashes and attacker-controlled cost parameters fail closed", async () => {
  assert.equal(await verifyPassword("anything", "bad hash"), false);
  assert.equal(await verifyPassword("anything", DUMMY_PASSWORD_HASH.replace("32768", "999999999")), false);
  assert.equal(await verifyPassword("anything", DUMMY_PASSWORD_HASH.replace(/0$/, "z")), false);
});

test("session tokens have 256 bits of randomness and only hashes are persisted", () => {
  const first = createSessionToken();
  const second = createSessionToken();
  assert.ok(isSessionToken(first.token));
  assert.equal(Buffer.from(first.token, "base64url").length, 32);
  assert.equal(first.tokenHash.length, 64);
  assert.equal(first.tokenHash, hashSessionToken(first.token));
  assert.notEqual(first.token, second.token);
  assert.equal(isSessionToken("user-controlled-token"), false);
});

test("login validates and normalizes tenant/email without trimming passwords", () => {
  const parsed = loginSchema.parse({ gymSlug: " Master-Gym ", email: " ADMIN@EXAMPLE.COM ", password: " password " });
  assert.deepEqual(parsed, { gymSlug: "master-gym", email: "admin@example.com", password: " password " });
  assert.equal(loginSchema.safeParse({ gymSlug: "../another", email: "bad", password: "x" }).success, false);
  assert.equal(
    loginSchema.safeParse({ gymSlug: "gym", email: "ok@example.com", password: "x".repeat(129) }).success,
    false,
  );
  assert.equal(newPasswordSchema.safeParse("short").success, false);
});

test("STAFF cannot satisfy ADMIN authorization and tenant scope is session-owned", () => {
  const staff: AuthContext = {
    sessionId: "session",
    user: { id: "staff", name: "Staff", email: "staff@example.com", role: "STAFF" },
    gym: { id: "gym-one", name: "Gym One", slug: "gym-one" },
  };
  assert.equal(hasRole(staff, ["ADMIN"]), false);
  assert.equal(hasRole(staff, ["ADMIN", "STAFF"]), true);
  assert.deepEqual(tenantScope(staff), { gymId: "gym-one" });
});

test("cross-origin requests fail and unexpected error details remain private", () => {
  const previous = process.env.APP_URL;
  process.env.APP_URL = "http://localhost:3000";
  try {
    assert.doesNotThrow(() => assertSameOrigin("http://localhost:3000"));
    assert.throws(() => assertSameOrigin("https://attacker.example"));
    assert.throws(() => assertSameOrigin(null));
    const safe = publicError(new Error("postgresql://private:secret@localhost/database"));
    assert.equal(safe.status, 503);
    assert.equal(JSON.stringify(safe).includes("secret"), false);
  } finally {
    if (previous === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previous;
  }
});
