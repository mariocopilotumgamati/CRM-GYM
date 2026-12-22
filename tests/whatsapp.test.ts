import { test } from "node:test";
import assert from "node:assert/strict";
import { whatsappNumber, whatsappLink } from "../src/lib/whatsapp";
test("WhatsApp normalizes Guatemala numbers and encodes draft text without sending", () => {
  assert.equal(whatsappNumber("5555-1234"), "50255551234");
  assert.equal(whatsappNumber("+1 (202) 555-0123"), "12025550123");
  for (const bad of ["", "000000000", "javascript:alert(1)", "123", "50255551234?x=1"])
    assert.throws(() => whatsappNumber(bad));
  const link = new URL(whatsappLink("55551234", "Hola Ana & José\n¿Renovamos?"));
  assert.equal(link.hostname, "wa.me");
  assert.equal(link.searchParams.get("text"), "Hola Ana & José\n¿Renovamos?");
});

test("WhatsApp input rejects numbers whose country would be guessed", async () => {
  const { customerSchema } = await import("../src/lib/membership-rules");
  const base = {
    firstName: "Ana",
    middleName: "",
    lastName: "López",
    secondLastName: "",
    phone: "55551234",
    birthDate: "",
    notes: "",
    communicationConsent: true,
    allowDuplicate: false,
  };
  const ok = (whatsapp: string) => customerSchema.safeParse({ ...base, whatsapp }).success;
  for (const good of ["", "5555 1234", "502 5555 1234", "+1 (202) 555-0123", "+50255551234"])
    assert.equal(ok(good), true, good);
  // 10 dígitos sin + irían a Egipto (+20); 00 y + con cero inicial no son números válidos.
  for (const bad of ["2025550123", "555512345", "0050255551234", "+0123456789", "5555-12a4", "+12345678"])
    assert.equal(ok(bad), false, bad);
  // Todo lo que el formulario acepta debe poder prepararse después, y un número inválido da un error mostrable.
  for (const good of ["5555 1234", "502 5555 1234", "+1 (202) 555-0123", "+50255551234"])
    assert.doesNotThrow(() => whatsappNumber(good.replace(/[\s()-]/g, "")), good);
  assert.throws(() => whatsappNumber("+12345678"), { name: "AppError", code: "INVALID_WHATSAPP" });
});
