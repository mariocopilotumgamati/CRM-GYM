import assert from "node:assert/strict";
import test from "node:test";
import { publicPageSchema } from "../src/lib/public-page";

const base = {
  publicPageEnabled: true,
  publicDescription: "",
  publicAddress: "",
  publicMapUrl: "",
  publicHours: "",
  version: 1,
};

test("publicPageSchema limpia el texto y acepta solo mapas https", () => {
  const ok = publicPageSchema.parse({
    ...base,
    publicDescription: "  Hola\u0000   mundo  ",
    publicAddress: "6a  avenida\n zona 1",
    publicHours: "Lunes a viernes  \n5:00 a 21:00",
    publicMapUrl: " https://maps.example/x ",
  });
  assert.equal(ok.publicDescription, "Hola mundo");
  assert.equal(ok.publicAddress, "6a avenida zona 1");
  assert.equal(ok.publicHours, "Lunes a viernes\n5:00 a 21:00");
  assert.equal(ok.publicMapUrl, "https://maps.example/x");
  for (const bad of [
    "http://x.test",
    "javascript:alert(1)",
    "https://user:pw@x.test",
    "no es url",
    `https://x.test/${"a".repeat(300)}`,
  ])
    assert.throws(() => publicPageSchema.parse({ ...base, publicMapUrl: bad }), bad);
  assert.throws(() => publicPageSchema.parse({ ...base, publicDescription: "a".repeat(501) }));
  assert.equal(publicPageSchema.parse({ ...base, publicPageEnabled: undefined }).publicPageEnabled, false);
});
