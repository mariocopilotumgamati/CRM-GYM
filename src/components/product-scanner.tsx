"use client";
import { useEffect, useRef, useState } from "react";
import type { ScannedProduct } from "@/lib/product-barcode";

export function ProductScanner({
  purpose,
  onProduct,
  disabled = false,
  onBusy,
}: {
  purpose: "sale" | "stock";
  onProduct: (product: ScannedProduct) => string;
  disabled?: boolean;
  onBusy?: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef(Promise.resolve());
  const callbacks = useRef({ onProduct, onBusy });
  const count = useRef(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    callbacks.current = { onProduct, onBusy };
  }, [onProduct, onBusy]);
  useEffect(() => {
    input.current?.focus();
  }, []);
  /** Un lector USB "teclea" el código: si el cursor no está en un campo de texto, la lectura se redirige a este campo. */
  useEffect(() => {
    function redirect(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === " ") return;
      const el = document.activeElement;
      if (
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        (el instanceof HTMLElement && el.isContentEditable)
      )
        return;
      if (
        el instanceof HTMLInputElement &&
        !["checkbox", "radio", "button", "submit", "reset", "file", "color", "range"].includes(el.type)
      )
        return;
      if (input.current && !input.current.disabled) input.current.focus();
    }
    document.addEventListener("keydown", redirect);
    return () => document.removeEventListener("keydown", redirect);
  }, []);
  function scan(code: string) {
    if (!code.trim()) return;
    count.current++;
    callbacks.current.onBusy?.(true);
    queue.current = queue.current.then(async () => {
      try {
        const response = await fetch(`/api/products/lookup?${new URLSearchParams({ code, purpose })}`, {
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "No fue posible buscar el producto.");
        setMessage(callbacks.current.onProduct(data));
        setError(false);
      } catch (e) {
        setMessage(e instanceof Error ? e.message : "No fue posible buscar el producto. Inténtalo de nuevo.");
        setError(true);
      } finally {
        count.current--;
        callbacks.current.onBusy?.(count.current > 0);
      }
    });
  }
  return (
    <div className="record-form">
      <label className="form-field">
        <span>Escanear código de barras o SKU exacto</span>
        <input
          ref={input}
          className="input"
          disabled={disabled}
          autoComplete="off"
          maxLength={60}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            e.stopPropagation();
            if (disabled) return;
            const code = e.currentTarget.value;
            e.currentTarget.value = "";
            scan(code);
          }}
        />
      </label>
      <small>Escanea en cualquier momento: el código se agrega solo. El lector USB debe terminar con Enter.</small>
      {message && (
        <p role={error ? "alert" : "status"} className={error ? "form-error" : undefined}>
          {message}
        </p>
      )}
    </div>
  );
}
