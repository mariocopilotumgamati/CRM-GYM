import type { LucideIcon } from "lucide-react";

/** Estado vacío centrado con icono grande; la acción es opcional y se pasa como enlace/botón. */
export function EmptyState({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="card empty-state">
      <span className="empty-icon">
        <Icon size={28} strokeWidth={1.5} aria-hidden="true" />
      </span>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {children}
    </div>
  );
}
