import { Pill } from "@/components/status-pill";
import { formatDateTime } from "@/lib/format";
import { readFile } from "node:fs/promises";
import path from "node:path";
async function loadStatus() {
  let state: { ok: boolean; at: string } | null = null;
  try {
    state = JSON.parse(await readFile(path.resolve("backups/status.json"), "utf8"));
  } catch {
    // Sin archivo de estado (p. ej. en Vercel, donde no corre el respaldo): se muestra como sin respaldo verificado.
  }
  const healthy =
    state?.ok && Number.isFinite(Date.parse(state.at)) && Date.now() - Date.parse(state.at) < 26 * 3600000;
  return { state, healthy };
}
export async function BackupStatus() {
  const { state, healthy } = await loadStatus();
  return (
    <section className="card record-card">
      <div className="card-head-row">
        <h2>Respaldos programados</h2>
        <Pill tone={healthy ? "ok" : "warn"}>{healthy ? "Al día" : "Revisar"}</Pill>
      </div>
      <p className={healthy ? "info-note" : "info-note warn"} role={healthy ? "status" : "alert"}>
        {healthy
          ? "Último respaldo cifrado y segunda copia verificados."
          : "Atención: no hay un respaldo cifrado correcto en las últimas 26 horas. Revisa el Programador de tareas y la configuración privada."}
      </p>
      {state && <p className="field-hint">Último intento: {formatDateTime(new Date(state.at))}</p>}
      <p className="field-hint">
        La fecha del respaldo no acredita una restauración. Consulta el manual y realiza restauraciones periódicas en
        una base nueva.
      </p>
    </section>
  );
}
