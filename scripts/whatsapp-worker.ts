import "dotenv/config";
import { dispatchOfficialMessages, enqueueMembershipReminders } from "../src/services/official-messages";
import { getDb } from "../src/lib/db";
try {
  const slug = process.argv[2];
  if (!slug) throw Error();
  let reminderFailure = false;
  try {
    const reminders = await enqueueMembershipReminders(slug);
    console.log(
      `Recordatorios nuevos: ${reminders.queued}; teléfonos inválidos omitidos: ${reminders.skippedInvalidPhone}.`,
    );
  } catch {
    reminderFailure = true;
    console.error("No se pudieron generar recordatorios automáticos; revisa la configuración privada.");
  }
  const result = await dispatchOfficialMessages(slug);
  console.log(
    result.disabled ? "Envíos deshabilitados; no se contactó a Meta." : `Trabajos procesados: ${result.processed}`,
  );
  if (reminderFailure) process.exitCode = 1;
} catch {
  console.error("No se completó el procesamiento. Revisa la configuración privada.");
  process.exitCode = 1;
} finally {
  await getDb().$disconnect();
}
