"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type ReactNode } from "react";

/**
 * Formulario de filtros por URL que se aplica solo: selectores y fechas al cambiar, texto tras una pausa.
 * Sin JavaScript sigue funcionando como un formulario GET normal; los campos vacíos no ensucian la dirección.
 */
export function AutoFilterForm({
  action,
  className,
  role,
  children,
}: {
  action: string;
  className?: string;
  role?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // Al salir de la pantalla se cancela la búsqueda pendiente: si no, el temporizador devolvería a esta lista.
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const apply = () => {
    window.clearTimeout(timer.current);
    if (!form.current?.checkValidity()) return form.current?.reportValidity();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form.current))
      if (typeof value === "string" && value !== "") params.set(key, value);
    start(() => router.replace(`${action}?${params}`, { scroll: false }));
  };
  return (
    <form
      ref={form}
      method="get"
      action={action}
      className={className}
      role={role}
      aria-busy={pending}
      data-pending={pending || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
      onChange={(event) => {
        const target = event.target as HTMLElement;
        window.clearTimeout(timer.current);
        if (target instanceof HTMLInputElement && (target.type === "text" || target.type === "search"))
          timer.current = window.setTimeout(apply, 300);
        else apply();
      }}
    >
      {children}
    </form>
  );
}
