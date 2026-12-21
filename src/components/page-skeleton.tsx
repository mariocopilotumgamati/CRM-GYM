import { CardGridSkeleton, DetailSkeleton, TableSkeleton } from "@/components/ui/skeleton";
/** Esqueleto mientras carga cualquier pantalla del panel; reserva el mismo espacio que el contenido final. */
export function PageSkeleton({ form = false, variant }: { form?: boolean; variant?: "table" | "cards" | "detail" }) {
  return (
    <div className="skeleton-page" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Cargando…</span>
      <div className="page-heading">
        <div>
          <i className="skeleton skeleton-title" />
          <i className="skeleton skeleton-line" />
        </div>
        <i className="skeleton skeleton-button" />
      </div>
      {variant === "table" ? (
        <TableSkeleton rows={7} bare />
      ) : variant === "cards" ? (
        <CardGridSkeleton items={8} bare />
      ) : variant === "detail" ? (
        <DetailSkeleton bare />
      ) : form ? (
        <div className="card skeleton-table">
          {[0, 1, 2].map((item) => (
            <div key={item} className="skeleton-field">
              <i className="skeleton skeleton-line" />
              <i className="skeleton skeleton-input" />
            </div>
          ))}
          <i className="skeleton skeleton-button" />
        </div>
      ) : (
        <>
          <div className="skeleton-kpis">
            {[0, 1, 2, 3].map((item) => (
              <i key={item} className="skeleton skeleton-card" />
            ))}
          </div>
          <div className="card skeleton-table">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="skeleton-row">
                <i className="skeleton skeleton-avatar" />
                <i className="skeleton skeleton-line" />
                <i className="skeleton skeleton-pill" />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
