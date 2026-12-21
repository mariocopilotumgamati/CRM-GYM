"use client";
import { useEffect } from "react";
import { toast } from "sonner";
import { imageFits, shrinkImage } from "@/lib/image-shrink";

const DEFAULT_MAX = 2 * 1024 * 1024;

/**
 * Fotos del celular sin trabas: cuando se elige una imagen demasiado pesada (o en un formato que el navegador lee pero
 * el servidor no), se reduce y convierte a JPEG en el dispositivo antes de enviarla. Cada campo puede fijar su límite
 * con `data-max-bytes`. Si no se puede preparar, se avisa y el campo queda vacío.
 */
export function ImageInputEnhancer() {
  useEffect(() => {
    const onChange = (event: Event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "file" || !input.accept.includes("image/")) return;
      if (input.dataset.shrinking === "done") {
        delete input.dataset.shrinking;
        return;
      }
      const file = input.files?.[0];
      const max = Number(input.dataset.maxBytes) || DEFAULT_MAX;
      if (!file || imageFits(file, max)) return;
      event.stopImmediatePropagation();
      shrinkImage(file, max)
        .then((prepared) => {
          const transfer = new DataTransfer();
          transfer.items.add(prepared);
          input.files = transfer.files;
          input.dataset.shrinking = "done";
          input.dispatchEvent(new Event("change", { bubbles: true }));
        })
        .catch(() => {
          input.value = "";
          toast.error("No pudimos preparar esa foto. Usa una imagen PNG, JPG o WebP.");
        });
    };
    document.addEventListener("change", onChange, true);
    return () => document.removeEventListener("change", onChange, true);
  }, []);
  return null;
}
