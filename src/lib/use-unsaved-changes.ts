"use client";

import { useEffect, type RefObject } from "react";

/**
 * Avisa antes de cerrar o recargar la pestaña si el formulario tiene cambios sin guardar.
 * Se marca al escribir y se limpia al enviar; el navegador muestra su propio mensaje.
 */
export function useUnsavedChanges(form: RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const element = form.current;
    if (!element) return;
    let dirty = false;
    const markDirty = () => {
      dirty = true;
    };
    const clear = () => {
      dirty = false;
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    element.addEventListener("input", markDirty);
    element.addEventListener("submit", clear);
    element.addEventListener("reset", clear);
    window.addEventListener("beforeunload", warn);
    return () => {
      element.removeEventListener("input", markDirty);
      element.removeEventListener("submit", clear);
      element.removeEventListener("reset", clear);
      window.removeEventListener("beforeunload", warn);
    };
  }, [form]);
}
