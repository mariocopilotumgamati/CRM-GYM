import "dotenv/config";
import { access } from "node:fs/promises";
import { applicationOrigin } from "../src/lib/security/origin";
const checks: { name: string; ok: boolean }[] = [];
try {
  const url = new URL(applicationOrigin());
  checks.push({
    name: "Dominio HTTPS de producción",
    ok: url.protocol === "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
  });
} catch {
  checks.push({ name: "APP_URL válido", ok: false });
}
checks.push({ name: "DATABASE_URL configurada", ok: !!process.env.DATABASE_URL });
for (const [name, value] of [
  ["Clave externa de respaldos", process.env.BACKUP_KEY_FILE],
  ["Segunda copia accesible", process.env.BACKUP_SECONDARY_DIR],
]) {
  let ok = false;
  try {
    if (value) {
      await access(value);
      ok = true;
    }
  } catch {}
  checks.push({ name: name!, ok });
}
checks.push({
  name: "Envíos reales de WhatsApp deshabilitados para entrega",
  ok: process.env.WHATSAPP_SEND_ENABLED !== "true",
});
checks.push({
  name: "Recordatorios automáticos de WhatsApp deshabilitados para entrega",
  ok: process.env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED !== "true",
});
for (const check of checks) console.log(`${check.ok ? "OK" : "PENDIENTE"}: ${check.name}`);
console.log("Revisión local: no publica, no cambia DNS y no confirma TLS externo ni dispositivos físicos.");
if (checks.some((c) => !c.ok)) process.exitCode = 1;
