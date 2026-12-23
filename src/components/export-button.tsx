import { Download, FileSpreadsheet } from "lucide-react";

/** Descarga la lista (solo ADMIN; el servidor vuelve a verificar el rol): Excel con formato y CSV para otros sistemas. */
export function ExportButton({
  kind,
  query = "",
}: {
  kind: "customers" | "products" | "expenses" | "payments";
  query?: string;
}) {
  const excel = `/api/export/${kind}${query}${query ? "&" : "?"}format=xlsx`;
  return (
    <>
      <a className="button button-outline button-default" href={excel} download>
        <FileSpreadsheet size={16} strokeWidth={1.75} aria-hidden="true" /> Exportar Excel
      </a>
      <a className="button button-outline button-default" href={`/api/export/${kind}${query}`} download>
        <Download size={16} strokeWidth={1.75} aria-hidden="true" /> CSV
      </a>
    </>
  );
}
