import assert from "node:assert/strict";
import test from "node:test";
import type { PublicGym } from "../src/lib/public-page";
import { buildFaq, buildJsonLd, buildLlmsTxt, jsonLdScript } from "../src/lib/public-page-seo";

const gym: PublicGym = {
  slug: "mi-gym",
  name: "Mi Gym",
  primaryColor: null,
  description: "Entrena con apoyo.",
  address: "6a avenida 1-23, zona 1",
  mapUrl: "https://maps.example/x",
  hours: "Lunes a viernes 5:00 a 21:00\nSábado 6:00 a 12:00",
  whatsapp: "50255123456",
  plans: [
    { id: "a", name: "Mensual", durationDays: 30, price: "1234.50" },
    { id: "b", name: "Día", durationDays: 1, price: "25.00" },
  ],
};

test("precio y datos salen igual en preguntas, JSON-LD y llms.txt", () => {
  const faq = buildFaq(gym);
  assert.match(faq[0].answer, /Mensual: Q 1,234\.50 por 30 días/);
  assert.match(faq[0].answer, /Día: Q 25\.00 por 1 día\./);
  const ld = buildJsonLd(gym, "https://crm.example") as {
    makesOffer: { price: string; priceCurrency: string }[];
    url: string;
  };
  assert.deepEqual(
    ld.makesOffer.map((o) => o.price),
    ["1234.50", "25.00"],
  );
  assert.equal(ld.makesOffer[0].priceCurrency, "GTQ");
  assert.equal(ld.url, "https://crm.example/g/mi-gym");
  const llms = buildLlmsTxt(gym, "https://crm.example");
  assert.match(llms, /- Mensual: Q 1,234\.50 por 30 días/);
  assert.match(llms, /WhatsApp: \+502 5512 3456/);
  assert.match(llms, /^# Mi Gym\n\n> Entrena con apoyo\./);
});

test("sin dato no hay línea, pregunta ni propiedad inventada", () => {
  const empty: PublicGym = { ...gym, description: "", address: "", mapUrl: "", hours: "", whatsapp: "", plans: [] };
  assert.deepEqual(buildFaq(empty), []);
  const ld = buildJsonLd(empty, "https://crm.example");
  for (const key of ["description", "telephone", "address", "hasMap", "makesOffer", "aggregateRating", "review"])
    assert.equal(key in ld, false, key);
  assert.doesNotMatch(buildLlmsTxt(empty, "https://crm.example"), /## (Planes|Horario|Dirección|Contacto)/);
});

test("un WhatsApp inválido no rompe la página", () => {
  assert.doesNotThrow(() => buildFaq({ ...gym, whatsapp: "abc" }));
  assert.equal("telephone" in buildJsonLd({ ...gym, whatsapp: "abc" }, "https://x.test"), false);
});

test("el JSON-LD no puede cerrar la etiqueta <script>", () => {
  const text = jsonLdScript({ name: "</script><script>alert(1)</script>" });
  assert.equal(text.includes("<"), false);
  assert.equal(JSON.parse(text).name, "</script><script>alert(1)</script>");
});
