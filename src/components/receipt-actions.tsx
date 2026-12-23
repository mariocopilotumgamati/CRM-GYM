import { Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";

/** Acciones del recibo: imprimir o guardar en PDF (mismo diseño) y descargar la imagen PNG para WhatsApp. */
export function ReceiptActions({ imageHref }: { imageHref: string }) {
  return (
    <div className="receipt-actions no-print">
      <PrintButton label="Imprimir o guardar PDF" />
      <a className={buttonVariants({ variant: "outline" })} href={imageHref} download>
        <Download size={16} aria-hidden="true" /> Descargar imagen
      </a>
    </div>
  );
}
