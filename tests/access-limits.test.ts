import assert from "node:assert/strict";
import { test } from "node:test";
import { clientIp } from "../src/lib/security/client-ip";
import { attemptKeys, clearableKeys } from "../src/lib/auth/service";
import { contentSecurityPolicy, HSTS } from "../src/lib/security/csp";

const headers = (values: Record<string, string>) => new Headers(values);

test("client IP is ignored unless a trusted proxy provides it", () => {
  const spoofed = headers({ "x-forwarded-for": "203.0.113.9", "x-real-ip": "203.0.113.9" });
  assert.equal(clientIp(spoofed, {}), null);
  assert.equal(clientIp(spoofed, { VERCEL: "1" }), "203.0.113.9");
  // Proxy propio: cuenta la última entrada, la que agrega ese proxy; lo que envía el navegador queda delante.
  assert.equal(
    clientIp(headers({ "x-forwarded-for": "1.1.1.1, 198.51.100.7" }), { TRUSTED_IP_HEADER: "X-Forwarded-For" }),
    "198.51.100.7",
  );
  assert.equal(clientIp(headers({ "x-forwarded-for": "not-an-ip" }), { VERCEL: "1" }), null);
  assert.equal(clientIp(headers({ "x-real-ip": "1.1.1.1" }), { TRUSTED_IP_HEADER: "bad header!" }), null);
});

test("IPv6 clients are grouped by /64 and IPv4-mapped addresses by IPv4", () => {
  const env = { VERCEL: "1" };
  assert.equal(clientIp(headers({ "x-forwarded-for": "2001:db8:1:2::abcd" }), env), "2001:0db8:0001:0002::/64");
  assert.equal(clientIp(headers({ "x-forwarded-for": "2001:db8:1:2:ffff:1:2:3" }), env), "2001:0db8:0001:0002::/64");
  assert.equal(clientIp(headers({ "x-forwarded-for": "::ffff:192.0.2.5" }), env), "192.0.2.5");
});

test("attempt keys keep the legacy account key without IP and isolate origins with IP", () => {
  const legacy = "a".repeat(64);
  assert.deepEqual(attemptKeys("login", "gym\0owner@example.test", null, legacy), {
    ip: null,
    ceiling: null,
    account: legacy,
  });
  const fromAttacker = attemptKeys("login", "gym\0owner@example.test", "203.0.113.9", legacy);
  const fromOwner = attemptKeys("login", "gym\0owner@example.test", "198.51.100.7", legacy);
  assert.notEqual(fromAttacker.account, fromOwner.account, "los fallos de otra IP no bloquean al dueño");
  assert.equal(fromAttacker.ceiling, fromOwner.ceiling, "el techo por cuenta es común a todas las IP");
  assert.notEqual(attemptKeys("recover", "gym\0owner@example.test", "203.0.113.9", legacy).ip, fromAttacker.ip);
  for (const key of [fromAttacker.ip, fromAttacker.ceiling, fromAttacker.account])
    assert.match(key ?? "", /^[a-f0-9]{64}$/);
  assert.deepEqual(
    clearableKeys(fromOwner),
    [fromOwner.account, fromOwner.ceiling],
    "un acceso correcto no reinicia el contador de la IP",
  );
});

test("CSP requires the nonce for scripts and only upgrades requests over HTTPS", () => {
  const production = contentSecurityPolicy("abc123", { https: true, dev: false });
  assert.match(production, /script-src 'self' 'nonce-abc123' 'strict-dynamic'(;|$)/);
  assert.doesNotMatch(production, /unsafe-eval/);
  assert.match(production, /frame-ancestors 'none'/);
  assert.match(production, /object-src 'none'/);
  assert.match(production, /upgrade-insecure-requests/);
  const local = contentSecurityPolicy("abc123", { https: false, dev: true });
  assert.doesNotMatch(local, /upgrade-insecure-requests/);
  assert.match(local, /'unsafe-eval'/);
  assert.equal(HSTS, "max-age=31536000");
});

test("database pool: bounded, configurable and smaller on Vercel", async () => {
  const { poolSize } = await import("../src/lib/db");
  assert.equal(poolSize({}), 10);
  assert.equal(poolSize({ VERCEL: "1" }), 5);
  assert.equal(poolSize({ DATABASE_POOL_MAX: "20" }), 20);
  assert.equal(poolSize({ DATABASE_POOL_MAX: "500" }), 30);
  assert.equal(poolSize({ DATABASE_POOL_MAX: "1" }), 2);
  assert.equal(poolSize({ DATABASE_POOL_MAX: "abc", VERCEL: "1" }), 5);
});

test("form operations: broken item lists are form errors and routes stay conservative", async () => {
  const { formItems, affectedRoutes } = await import("../src/lib/form-operations");
  assert.deepEqual(formItems(undefined), []);
  assert.deepEqual(formItems('[{"id":"a","quantity":1}]'), [{ id: "a", quantity: 1 }]);
  for (const broken of ["{", "", "[1,"])
    assert.throws(() => formItems(broken, ""), { code: "FORM_ITEMS", status: 400 });
  // Dinero, stock y membresías invalidan todo; incluye Gastos y Cobranza, que antes faltaban.
  for (const operation of ["sale", "enroll", "compensation", "cash-close", "expense", "unknown"]) {
    const routes = affectedRoutes(operation);
    for (const route of ["/caja", "/reportes", "/dashboard", "/gastos", "/cobranza", "/clientes"])
      assert.ok(routes.includes(route), `${operation} → ${route}`);
  }
  assert.deepEqual(affectedRoutes("official-message"), ["/mensajes"]);
});

test("maintenance helpers: Guatemala date from the time zone, ADMIN check and cached WhatsApp config", async () => {
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  assert.equal(todayGuatemala(new Date("2026-12-15T05:59:59Z")), "2026-12-14");
  assert.equal(todayGuatemala(new Date("2026-12-15T06:00:00Z")), "2026-12-15");
  const { assertAdmin } = await import("../src/lib/auth/roles");
  assert.doesNotThrow(() => assertAdmin({ user: { role: "ADMIN" } } as never, "x"));
  assert.throws(() => assertAdmin({ user: { role: "STAFF" } } as never, "Solo ADMIN."), {
    code: "FORBIDDEN",
    status: 403,
    message: "Solo ADMIN.",
  });
  const { whatsappConfig } = await import("../src/services/whatsapp-config");
  const previous = process.env.WHATSAPP_CONFIG_JSON;
  try {
    const gym = (phoneId: string) => ({ phoneId, token: "t".repeat(20), templates: [] });
    process.env.WHATSAPP_CONFIG_JSON = JSON.stringify({ a: gym("111") });
    assert.equal(whatsappConfig("a").phoneId, "111");
    // Cambiar la variable invalida el valor memorizado.
    process.env.WHATSAPP_CONFIG_JSON = JSON.stringify({ a: gym("222") });
    assert.equal(whatsappConfig("a").phoneId, "222");
    process.env.WHATSAPP_CONFIG_JSON = JSON.stringify({ a: gym("333"), b: gym("333") });
    assert.throws(() => whatsappConfig("a"), { code: "WA_CONFIG" });
    process.env.WHATSAPP_CONFIG_JSON = "{";
    assert.throws(() => whatsappConfig("a"), { code: "WA_CONFIG" });
  } finally {
    if (previous === undefined) delete process.env.WHATSAPP_CONFIG_JSON;
    else process.env.WHATSAPP_CONFIG_JSON = previous;
  }
});
