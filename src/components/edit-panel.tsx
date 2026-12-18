"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Panel de edición: botón que abre un panel lateral en escritorio y una hoja inferior en teléfono (`<dialog>`:
 * foco atrapado, Escape y clic fuera lo cierran). El servidor le pasa un `key` que cambia al guardar (versión o
 * fecha de actualización), así el panel vuelve cerrado tras guardar y sigue abierto, con el error, si falla.
 */
export function EditPanel({
  label,
  title,
  description,
  icon,
  variant = "outline",
  size = "sm",
  children,
}: {
  label: string;
  title: string;
  description?: string;
  icon?: ReactNode;
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
        {icon}
        {label}
      </Button>
      <dialog
        ref={ref}
        className="edit-panel"
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === ref.current) setOpen(false);
        }}
      >
        <header className="edit-panel-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button type="button" className="edit-panel-close" aria-label="Cerrar" onClick={() => setOpen(false)}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="edit-panel-body">{children}</div>
      </dialog>
    </>
  );
}
