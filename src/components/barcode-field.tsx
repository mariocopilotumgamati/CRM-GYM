"use client";
import { useState } from "react";
import { generateProductBarcode } from "@/lib/product-barcode";
import { Button } from "@/components/ui/button";

export function BarcodeField({ value = "", disabled = false }: { value?: string | null; disabled?: boolean }) {
  const [barcode, setBarcode] = useState(value ?? "");
  return (
    <div className="form-field">
      <label>
        <span>Código de barras (opcional)</span>
        <input
          className="input"
          name="barcode"
          value={barcode}
          disabled={disabled}
          maxLength={60}
          pattern="[\x20-\x7E]*"
          onChange={(e) => setBarcode(e.target.value)}
        />
      </label>
      {!barcode.trim() && (
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => setBarcode(generateProductBarcode())}
        >
          Generar código
        </Button>
      )}
      <small>Guarda el producto para conservar el código e imprimir su etiqueta Code128. El SKU no cambia.</small>
    </div>
  );
}
