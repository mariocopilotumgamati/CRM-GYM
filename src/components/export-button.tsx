import { Download } from "lucide-react";

/** Descarga CSV de la lista (solo ADMIN; el servidor vuelve a verificar el rol). */
export function ExportButton({
  kind,
  query = "",
}: {
  kind: "customers" | "products" | "expenses" | "payments";
  query?: string;
}) {
  return (
    <a className="button button-outline button-default" href={`/api/export/${kind}${query}`} download>
      <Download size={16} strokeWidth={1.75} aria-hidden="true" /> Exportar CSV
    </a>
  );
}
