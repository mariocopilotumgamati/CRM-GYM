import "server-only";
import bwipjs from "bwip-js/node";
import { barcodeSchema } from "@/lib/product-barcode";

export function barcodeLabel(value: string) {
  const barcode = barcodeSchema.parse(value);
  if (!barcode) throw new Error("Código de barras requerido.");
  const svg = bwipjs.toSVG({
    bcid: "code128",
    text: barcode,
    scale: 2,
    height: 18,
    paddingwidth: 12,
    paddingheight: 4,
    backgroundcolor: "FFFFFF",
    barcolor: "000000",
  });
  const dimensions = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  if (!dimensions) throw new Error("No fue posible preparar la etiqueta.");
  return {
    src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    width: Number(dimensions[1]),
    height: Number(dimensions[2]),
  };
}
