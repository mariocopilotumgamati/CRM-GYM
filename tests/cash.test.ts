import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { z } from "zod";
import { addCashMovement } from "../src/services/cash";

const admin = {
  sessionId: "test",
  gym: { id: "gym", name: "Caja", slug: "caja" },
  user: { id: "admin", name: "Admin", email: "admin@example.test", role: "ADMIN" as const },
};
const movement = {
  cashShiftId: "turno",
  amount: "1.00",
  type: "EXPENSE",
  reason: "Retiro de prueba",
  requestKey: randomUUID(),
};

test("caja rechaza movimientos de STAFF antes de acceder a la base", async () => {
  await assert.rejects(addCashMovement({ ...admin, user: { ...admin.user, role: "STAFF" } }, movement), {
    code: "FORBIDDEN",
  });
});

test("caja rechaza montos cero, negativos y fracciones de centavo", async () => {
  for (const type of ["INCOME", "EXPENSE"]) {
    for (const amount of [
      "0",
      "0.0",
      "0.00",
      "000.00",
      "-0.01",
      "0.001",
      "1e2",
      "NaN",
      "Infinity",
      " 1",
      "1,00",
      "100000000",
      "",
    ]) {
      await assert.rejects(addCashMovement(admin, { ...movement, type, amount }), z.ZodError);
    }
  }
});

test("caja exige tipo, motivo, turno y clave válidos antes de acceder a la base", async () => {
  for (const changes of [
    { type: "WITHDRAWAL" },
    { reason: "   " },
    { reason: "corto" },
    { reason: "x".repeat(501) },
    { cashShiftId: "" },
    { requestKey: "invalida" },
  ]) {
    await assert.rejects(addCashMovement(admin, { ...movement, ...changes }), z.ZodError);
  }
});
