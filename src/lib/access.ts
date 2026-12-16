import { z } from "zod";
export const QR_PREFIX = "MG1:";
export const qrPayload = z.string().regex(/^MG1:[A-Za-z0-9_-]{43}$/, "QR inválido");
export const CARD_PREFIX = "MGC1:";
export const cardPayload = z.string().regex(/^MGC1:[A-Za-z0-9_-]{43}$/, "Credencial de tarjeta inválida");
export const accessInput = z
  .object({
    source: z.enum(["QR", "CARD", "MANUAL"]),
    value: z.string().trim().min(1).max(80),
    requestKey: z.string().uuid(),
    override: z.boolean().default(false),
    reason: z.string().trim().max(500).default(""),
  })
  .refine((data) => !data.override || data.reason.length >= 10, "Explica la excepción con al menos 10 caracteres.");
export type AccessResult = {
  allowed: boolean;
  duplicate: boolean;
  message: string;
  customer: { id: string; code: string; name: string; hasPhoto?: boolean };
  membership: { status: string; startDate: string; endDate: string; daysRemaining: number } | null;
  attendanceId: string | null;
  recordedAt: string | null;
};
