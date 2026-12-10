"use client";
import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { CheckCircle2, Download, MessageCircle, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { prepareQrMessageAction, reportQrMessageAction } from "@/app/(workspace)/clientes/[id]/whatsapp-actions";
import { qrMessageKinds, qrMessageText, type QrMessageKind } from "@/lib/qr-message";

type Props = { customerId: string; name: string; gym: string; phone: string; qrVersion: number; validUntil: string | null; defaultKind: QrMessageKind };

/** Envío asistido: abre el chat del número del cliente con el mensaje y adjunta la imagen del QR desde la hoja de compartir. */
export function QrWhatsappShare({ customerId, name, gym, phone, qrVersion, validUntil, defaultKind }: Props) {
  const [kind, setKind] = useState<QrMessageKind>(defaultKind);
  const [body, setBody] = useState(() => qrMessageText(defaultKind, { name, gym, validUntil }));
  const [messageId, setMessageId] = useState<string>();
  const [reported, setReported] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const requestKey = useRef(crypto.randomUUID());
  const qrUrl = `/api/customers/${customerId}/qr?v=${qrVersion}`;

  function pick(next: QrMessageKind) { setKind(next); setBody(qrMessageText(next, { name, gym, validUntil })); setMessageId(undefined); setReported(false); requestKey.current = crypto.randomUUID(); }
  function edit(value: string) { setBody(value); setMessageId(undefined); setReported(false); requestKey.current = crypto.randomUUID(); }

  function openChat() {
    setError("");
    start(async () => {
      const result = await prepareQrMessageAction({ customerId, body, requestKey: requestKey.current });
      if (result.error || !result.link) { setError(result.error ?? "No se pudo preparar el mensaje."); return; }
      setMessageId(result.id);
      window.open(result.link, "_blank", "noopener,noreferrer");
    });
  }
  async function shareQr() {
    setError("");
    try {
      const blob = await (await fetch(qrUrl, { cache: "no-store" })).blob();
      const file = new File([blob], `qr-${name.replace(/\s+/g, "-").toLowerCase()}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: body }); return; }
      const link = document.createElement("a"); link.href = URL.createObjectURL(file); link.download = file.name; link.click(); URL.revokeObjectURL(link.href);
      toast.info("Tu navegador no puede compartir imágenes: se descargó el QR para adjuntarlo en WhatsApp.");
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError("No se pudo compartir la imagen. Descárgala y adjúntala en WhatsApp.");
    }
  }
  function report() {
    if (!messageId) return;
    start(async () => {
      const result = await reportQrMessageAction({ id: messageId, customerId });
      if (result.error) { setError(result.error); return; }
      setReported(true); toast.success("Envío anotado. WhatsApp no lo confirma: es lo que declaras tú.");
    });
  }

  return <section className="card record-card qr-share" id="whatsapp" aria-label="Enviar QR por WhatsApp">
    <h2><MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" /> Enviar QR por WhatsApp</h2>
    <p className="record-help">Destino: <strong>+{phone}</strong>. El mensaje y el QR salen desde tu WhatsApp cuando tú pulsas Enviar; el sistema no envía nada por sí solo.</p>
    <div className="qr-share-grid">
      <Image unoptimized src={qrUrl} alt="Código QR del cliente" width={160} height={160} className="qr-image" />
      <div className="qr-share-form">
        <div className="segmented" role="group" aria-label="Tipo de mensaje">
          {qrMessageKinds.map(item => <button type="button" key={item.value} className="segment" aria-pressed={kind === item.value} onClick={() => pick(item.value)}>{item.label}</button>)}
        </div>
        <label className="field"><span>Mensaje (puedes editarlo)</span><textarea className="input" rows={5} maxLength={1000} value={body} onChange={event => edit(event.target.value)} /></label>
      </div>
    </div>
    <ol className="qr-steps">
      <li><span>1</span><div><strong>Abrir el chat con el mensaje</strong><Button type="button" onClick={openChat} disabled={pending || !body.trim()}><MessageCircle size={16} aria-hidden="true" /> Abrir WhatsApp</Button></div></li>
      <li><span>2</span><div><strong>Adjuntar el QR</strong><Button type="button" variant="outline" onClick={() => void shareQr()}><Share2 size={16} aria-hidden="true" /> Compartir imagen del QR</Button><a className="record-link" href={qrUrl} download={`qr-${name}.png`}><Download size={14} aria-hidden="true" /> Descargar</a></div></li>
      <li><span>3</span><div><strong>Cuando lo envíes, anótalo</strong>{reported ? <p className="pill pill-ok"><CheckCircle2 size={14} aria-hidden="true" /> Envío anotado</p> : <Button type="button" variant="outline" onClick={report} disabled={pending || !messageId}>Ya lo envié</Button>}{!messageId && !reported && <small className="record-help">Disponible después del paso 1.</small>}</div></li>
    </ol>
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
