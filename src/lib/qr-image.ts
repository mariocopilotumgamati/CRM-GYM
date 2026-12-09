import "server-only";
import QRCode from "qrcode";
import { QR_PREFIX } from "./access";

export function customerQrPng(token: string) {
  return QRCode.toBuffer(QR_PREFIX + token, { type: "png", width: 480, margin: 4, errorCorrectionLevel: "M" });
}
