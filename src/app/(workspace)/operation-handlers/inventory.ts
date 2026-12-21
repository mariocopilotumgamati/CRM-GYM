import "server-only";
import { formItems } from "@/lib/form-operations";
import { MAX_PRODUCT_IMAGE_BYTES } from "@/lib/product-image";
import { saveProduct, adjustStock, createSale, decideSalePayment } from "@/services/inventory";
import { checked, idOf, readUpload, tooLarge, TWO_MB, type OperationHandler } from "./shared";

/** Productos, existencias, ventas y revisión de transferencias de venta. */
export const inventoryOperations: Record<string, OperationHandler> = {
  product: async (ctx, data, form) => {
    if (tooLarge(form, "image", MAX_PRODUCT_IMAGE_BYTES)) return { error: "La foto debe pesar como máximo 2 MB." };
    // El servicio valida el tipo con los propios bytes; solo recibe el contenido.
    const image = await readUpload(form, "image");
    await saveProduct(
      ctx,
      {
        ...data,
        id: idOf(data) || undefined,
        isActive: checked(data, "isActive"),
        removeImage: checked(data, "removeImage"),
      },
      image?.bytes,
    );
    return { destination: "/inventario" };
  },
  stock: async (ctx, data) => {
    await adjustStock(ctx, data);
    return { destination: "/inventario" };
  },
  sale: async (ctx, data, form) => {
    if (tooLarge(form, "evidence", TWO_MB)) return { error: "El comprobante debe pesar como máximo 2 MB." };
    const evidence = await readUpload(form, "evidence", { image: true });
    const saleId = await createSale(
      ctx,
      {
        requestKey: data.requestKey,
        received: checked(data, "received"),
        method: data.method,
        reference: data.reference,
        expectedTotal: data.expectedTotal,
        expectedPromotionId: data.expectedPromotionId,
        items: formItems(data.items, ""),
      },
      evidence,
    );
    return { destination: `/ventas/${saleId}` };
  },
  "sale-decision": async (ctx, data) => ({ destination: `/ventas/${await decideSalePayment(ctx, data)}` }),
};
