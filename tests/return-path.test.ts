import { test } from "node:test";
import assert from "node:assert/strict";
import { safeReturnPath } from "../src/lib/return-path";

test("return path after login accepts only internal workspace routes", () => {
  assert.equal(safeReturnPath("/clientes/abc?estado=activos"), "/clientes/abc?estado=activos");
  assert.equal(safeReturnPath("/caja"), "/caja");
  for (const bad of [
    undefined,
    ["/caja"],
    "",
    "/",
    "caja",
    "//evil.example",
    "/\\evil.example",
    "https://evil.example/caja",
    "javascript:alert(1)",
    "/login",
    "/login?volver=/caja",
    "/api/reports",
    "/socio/rutina",
    "/caja\r\nSet-Cookie: x=1",
    `/${"a".repeat(400)}`,
  ])
    assert.equal(safeReturnPath(bad), null, String(bad));
});
