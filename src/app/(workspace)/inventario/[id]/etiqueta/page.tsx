import Image from "next/image";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getProductLabel } from "@/services/inventory";
import { AppError } from "@/lib/errors";
import { barcodeLabel } from "@/lib/barcode-label";
import { PrintButton } from "@/components/print-button";

export default async function ProductLabel({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireRole(["ADMIN"]);
  const { id } = await params;
  const product = await getProductLabel(ctx, id).catch((e) => {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const image = barcodeLabel(product.barcode!);
  return (
    <>
      <p className="no-print">Etiqueta Code128. Imprime al 100 % de escala, sin ajustar a página.</p>
      <div className="product-label-scroll">
        <article className="product-label" style={{ width: `${image.width * 0.127}mm` }}>
          <h1>{ctx.gym.name}</h1>
          <p>{product.name}</p>
          <Image
            unoptimized
            src={image.src}
            alt={`Código de barras ${product.barcode}`}
            width={image.width}
            height={image.height}
          />
          <strong>{product.barcode}</strong>
          <small>SKU: {product.sku}</small>
        </article>
      </div>
      <PrintButton />
    </>
  );
}
