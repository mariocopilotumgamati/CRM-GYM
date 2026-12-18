import "server-only";
import { z } from "zod";
import { AppError } from "@/lib/errors";
const configSchema = z.record(
  z.string(),
  z.object({
    // Con Zernio, phoneId es el accountId y token la API key.
    provider: z.enum(["meta", "zernio"]).default("meta"),
    phoneId: z.string().regex(/^(\d+|[a-f0-9]{24})$/),
    token: z.string().min(20),
    version: z
      .string()
      .regex(/^v\d+\.0$/)
      .default("v26.0"),
    templates: z
      .array(
        z.object({
          name: z
            .string()
            .regex(/^[a-z0-9_]+$/)
            .max(128),
          language: z.string().max(20),
          parameters: z.number().int().min(0).max(10),
          header: z.enum(["IMAGE"]).optional(),
        }),
      )
      .max(100),
    qrWelcome: z
      .object({
        template: z
          .string()
          .regex(/^[a-z0-9_]+$/)
          .max(128),
        language: z.string().max(20),
      })
      .optional(),
    qrReentry: z
      .object({
        template: z
          .string()
          .regex(/^[a-z0-9_]+$/)
          .max(128),
        language: z.string().max(20),
      })
      .optional(),
    membershipReminder: z
      .object({
        template: z
          .string()
          .regex(/^[a-z0-9_]+$/)
          .max(128),
        language: z.string().max(20),
        daysBefore: z.number().int().min(0).max(30),
      })
      .optional(),
  }),
);
// Se valida una vez por valor de la variable: el worker y cada envío ya no vuelven a parsear el JSON.
let parsed: { raw: string; all: z.infer<typeof configSchema> | null } | undefined;
function allConfigs() {
  const raw = process.env.WHATSAPP_CONFIG_JSON ?? "{}";
  if (parsed?.raw !== raw) {
    let all: z.infer<typeof configSchema> | null = null;
    try {
      const candidate = configSchema.parse(JSON.parse(raw));
      const ids = Object.values(candidate).map((c) => c.phoneId);
      if (new Set(ids).size === ids.length) all = candidate;
    } catch {
      // Falla cerrado: sin configuración válida no se envía nada. Se avisa sin imprimir el contenido (tiene tokens).
      console.error("WHATSAPP_CONFIG_JSON no es válida: la mensajería oficial queda desactivada.");
    }
    parsed = { raw, all };
  }
  return parsed.all;
}
export function whatsappConfig(slug: string) {
  const config = allConfigs()?.[slug];
  if (!config)
    throw new AppError("WA_CONFIG", "WhatsApp oficial requiere configuración privada y plantillas aprobadas.", 503);
  return config;
}
