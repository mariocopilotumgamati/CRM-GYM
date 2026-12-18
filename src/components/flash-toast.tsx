"use client";
import { useEffect } from "react";
import { toast } from "sonner";

/**
 * Muestra una sola vez el aviso que dejó la operación anterior (cookie breve `flash`, «id|mensaje») y la borra.
 * El id evita que el modo estricto o un nuevo render repitan el aviso.
 */
export function FlashToast({ value }: { value?: string }) {
  useEffect(() => {
    if (!value) return;
    const [id, ...rest] = value.split("|");
    const message = rest.join("|");
    if (message) toast.success(message, { id });
    document.cookie = "flash=; Max-Age=0; Path=/; SameSite=Lax";
  }, [value]);
  return null;
}
