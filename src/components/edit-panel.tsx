"use client";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveDrawer } from "@/components/ui/responsive-drawer";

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
  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
        {icon}
        {label}
      </Button>
      <ResponsiveDrawer open={open} onClose={() => setOpen(false)} title={title} description={description}>
        {children}
      </ResponsiveDrawer>
    </>
  );
}
