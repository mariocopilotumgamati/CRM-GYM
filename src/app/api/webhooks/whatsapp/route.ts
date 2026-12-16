import { timingSafeEqual } from "node:crypto";
import { receiveWhatsApp } from "@/services/official-messages";
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  const token = q.get("hub.verify_token") ?? "";
  if (
    !expected ||
    q.get("hub.mode") !== "subscribe" ||
    Buffer.byteLength(token) !== Buffer.byteLength(expected) ||
    !timingSafeEqual(Buffer.from(token), Buffer.from(expected))
  )
    return new Response("Forbidden", { status: 403 });
  return new Response(q.get("hub.challenge") ?? "", {
    headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" },
  });
}
export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 262144) return new Response(null, { status: 413 });
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 262144) return new Response(null, { status: 413 });
    await receiveWhatsApp(raw, request.headers.get("x-hub-signature-256") ?? "");
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 400 });
  }
}
