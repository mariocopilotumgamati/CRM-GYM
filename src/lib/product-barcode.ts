import { z } from "zod";

export const barcodeSchema = z
  .string()
  .trim()
  .max(60)
  .regex(/^[\x20-\x7E]*$/, "Usa letras, números o símbolos ASCII imprimibles.")
  .transform((value) => value || null)
  .nullable()
  .optional();
export type ScannedProduct = {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  price: string;
  stock: number;
  version: number;
  isActive: boolean;
  image?: string | null;
};

export function generateProductBarcode() {
  return `MG${crypto.randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
}
