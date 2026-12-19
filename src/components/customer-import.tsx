"use client";

import { plural } from "@/lib/format";
import { useState, useTransition } from "react";
import { CheckCircle2, Download, FileSpreadsheet, TriangleAlert, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { importCustomersAction, type ImportState } from "@/app/(workspace)/clientes/importar/actions";
import { Button } from "@/components/ui/button";
import { mapImportRows, parseCsv } from "@/lib/csv";
import { Pill } from "@/components/status-pill";
import { DataTable } from "@/components/data-table";

const template =
  "Nombre,Apellido,Teléfono,WhatsApp,Fecha de nacimiento,Notas\nMaría,López,5555-1234,5555-1234,15/03/1990,Prefiere clases de la mañana\n";
const MAX_BYTES = 1024 * 1024;

export function CustomerImport() {
  const [records, setRecords] = useState<ReturnType<typeof mapImportRows>["records"]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [state, setState] = useState<ImportState>({});
  const [pending, start] = useTransition();

  const reset = () => {
    setRecords([]);
    setNotes([]);
    setFileName("");
    setState({});
  };
  const read = async (file: File) => {
    reset();
    if (file.size > MAX_BYTES) {
      setState({ error: "El archivo debe pesar como máximo 1 MB." });
      return;
    }
    if (/\.xlsx?$/i.test(file.name)) {
      setState({ error: "Guarda el Excel como «CSV UTF-8» (Archivo → Guardar como) y súbelo de nuevo." });
      return;
    }
    const text = await file.text();
    const { records: mapped, missing, unknown } = mapImportRows(parseCsv(text));
    if (missing.length) {
      setState({
        error: `Faltan columnas obligatorias: ${missing.map((m) => ({ firstName: "Nombre", lastName: "Apellido", phone: "Teléfono" })[m]).join(", ")}. Descarga la plantilla.`,
      });
      return;
    }
    setFileName(file.name);
    setRecords(mapped);
    setNotes([
      ...(text.includes("\uFFFD") ? ["Algunos caracteres no se leyeron bien; guarda el archivo como CSV UTF-8."] : []),
      ...(unknown.length ? [`Columnas ignoradas: ${unknown.join(", ")}.`] : []),
    ]);
    start(async () => setState(await importCustomersAction(mapped, false)));
  };
  const commit = () =>
    start(async () => {
      const result = await importCustomersAction(records, true);
      setState(result);
      if (result.committed && !result.error)
        toast.success(plural(result.imported ?? 0, "socio importado", "socios importados"));
    });
  const done = state.committed && !state.error;

  return (
    <div className="import-grid">
      <section className="card record-card">
        <h2>1. Prepara tu archivo</h2>
        <p>
          Usa Excel o Google Sheets y guarda como <strong>CSV UTF-8</strong>. Obligatorios: Nombre, Apellido y Teléfono.
          Opcionales: WhatsApp, Fecha de nacimiento (DD/MM/AAAA) y Notas.
        </p>
        <ul className="detail-list">
          <li>
            <span>Solo se crean socios; las membresías y cobros se registran después.</span>
          </li>
          <li>
            <span>No se activa el consentimiento de WhatsApp: se pide a cada socio.</span>
          </li>
          <li>
            <span>Se omiten los duplicados por teléfono o nombre. Máximo 1,000 filas.</span>
          </li>
        </ul>
        <a
          className="button button-outline button-default"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent("\uFEFF" + template)}`}
          download="plantilla-socios.csv"
        >
          <Download size={16} strokeWidth={1.75} aria-hidden="true" /> Descargar plantilla
        </a>
      </section>
      <section className="card record-card">
        <h2>2. Sube y revisa</h2>
        <label className="dropzone">
          <Upload size={22} strokeWidth={1.75} aria-hidden="true" />
          <span>{fileName || "Elegir archivo CSV"}</span>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label="Archivo CSV de socios"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void read(f);
            }}
            disabled={pending}
          />
        </label>
        {state.error && (
          <p role="alert" className="form-error">
            {state.error}
          </p>
        )}
        {notes.map((n) => (
          <p key={n} className="record-help">
            <TriangleAlert size={14} aria-hidden="true" /> {n}
          </p>
        ))}
        {state.summary && (
          <div className="chips" aria-label="Resumen">
            <Pill tone="ok">
              {state.summary.ok} {done ? "importados" : "listos para importar"}
            </Pill>
            <Pill tone="neutral">{state.summary.duplicate} duplicados omitidos</Pill>
            <Pill tone="bad">{state.summary.error} con error</Pill>
          </div>
        )}
        {state.results && !!state.results.length && (
          <DataTable label="Resultado de la importación">
            <thead>
              <tr>
                <th>Fila</th>
                <th>Socio</th>
                <th>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {state.results.slice(0, 200).map((r) => (
                <tr key={r.line}>
                  <td>{r.line}</td>
                  <td>{r.name}</td>
                  <td>
                    {r.status === "ok" ? (
                      <Pill tone="ok" dot={false}>
                        <CheckCircle2 size={12} aria-hidden="true" /> {done ? "Importado" : "Nuevo"}
                      </Pill>
                    ) : r.status === "duplicate" ? (
                      <Pill tone="neutral">Duplicado: {r.reason}</Pill>
                    ) : (
                      <Pill tone="bad" dot={false}>
                        <XCircle size={12} aria-hidden="true" /> {r.reason}
                      </Pill>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
        {state.results && state.results.length > 200 && (
          <p className="record-help">Se muestran las primeras 200 filas de {state.results.length}.</p>
        )}
        <div className="import-actions">
          {!done && (
            <Button type="button" onClick={commit} disabled={pending || !state.summary?.ok}>
              <FileSpreadsheet size={16} strokeWidth={1.75} aria-hidden="true" />{" "}
              {pending ? "Procesando…" : `Importar ${plural(state.summary?.ok ?? 0, "socio")}`}
            </Button>
          )}
          {(records.length > 0 || done) && (
            <Button type="button" variant="outline" onClick={reset} disabled={pending}>
              {done ? "Importar otro archivo" : "Cancelar"}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
