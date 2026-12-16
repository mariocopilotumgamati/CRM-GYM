import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { applicationOrigin } from "@/lib/security/origin";
import type { whatsappConfig } from "./whatsapp-config";

type Config = ReturnType<typeof whatsappConfig>;
type Message = {
  to: string;
  template: string;
  language: string;
  parameters: string[];
  header?: { id: string } | { link: string };
};

/** Envía una plantilla aprobada por Meta directo o por Zernio. No reintenta. */
export function sendTemplate(config: Config, message: Message, transport: typeof fetch, requestKey: string) {
  const { to, template, language, parameters, header } = message;
  const zernio = config.provider === "zernio";
  const url = zernio
    ? "https://zernio.com/api/v1/inbox/conversations"
    : `https://graph.facebook.com/${config.version}/${config.phoneId}/messages`;
  const components = [
    ...(header ? [{ type: "header", parameters: [{ type: "image", image: header }] }] : []),
    ...(parameters.length ? [{ type: "body", parameters: parameters.map((text) => ({ type: "text", text })) }] : []),
  ];
  const body = zernio
    ? {
        accountId: config.phoneId,
        participantId: to,
        templateName: template,
        templateLanguage: language,
        templateParams: parameters,
        ...(header ? { headerMedia: header } : {}),
      }
    : {
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: { name: template, language: { code: language }, ...(components.length ? { components } : {}) },
      };
  return transport(url, {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify(body),
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
      ...(zernio ? { "Idempotency-Key": requestKey } : {}),
    },
  });
}

const id = z.string().min(1).max(512);
export async function messageId(config: Config, response: Response) {
  const json: unknown = await response.json();
  return config.provider === "zernio"
    ? z.object({ data: z.object({ messageId: id }) }).parse(json).data.messageId
    : z.object({ messages: z.array(z.object({ id })).min(1) }).parse(json).messages[0].id;
}

const sign = (jobId: string, expires: number, secret: string) =>
  createHmac("sha256", secret).update(`qr-link:${jobId}:${expires}`).digest("hex");

/** Enlace temporal firmado para que el proveedor descargue el PNG; nunca contiene el qrToken. */
export function qrImageLink(jobId: string, secret: string) {
  const origin = applicationOrigin();
  if (!origin.startsWith("https://")) throw new Error("HTTPS required");
  const expires = Date.now() + 3600000;
  return `${origin}/api/whatsapp/qr/${jobId}?expires=${expires}&signature=${sign(jobId, expires, secret)}`;
}

export function validQrLink(jobId: string, expires: string, signature: string, secret: string) {
  if (!/^\d{13}$/.test(expires) || Number(expires) < Date.now() || !/^[a-f0-9]{64}$/.test(signature)) return false;
  return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(sign(jobId, Number(expires), secret), "hex"));
}
