"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { CheckCircle2, ClipboardCheck, Download, MessageCircle, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/status-pill";
import { prepareQrMessageAction, reportQrMessageAction } from "@/app/(workspace)/clientes/[id]/whatsapp-actions";
import { prettyPhone } from "@/lib/whatsapp";
import { qrMessageKinds, qrMessageText, type QrMessageKind } from "@/lib/qr-message";

type Props = {
  customerId: string;
  name: string;
  gym: string;
  phone: string;
  qrVersion: number;
  validUntil: string | null;
  planName?: string | null;
  defaultKind: QrMessageKind;
};
type Result = "shared" | "pasted" | "downloaded";

const hints: Record<Result, string> = {
  shared: "Elige el chat del cliente en WhatsApp: el QR va con el mensaje como pie de foto.",
  pasted: "Se abrió el chat con el mensaje escrito y el QR quedó copiado: pégalo (Ctrl+V) y presiona Enviar.",
  downloaded: "Se abrió el chat con el mensaje escrito y se descargó el QR: adjúntalo y presiona Enviar.",
};

/**
 * Envío asistido en un solo paso: el sistema nunca envía solo.
 * Celular: hoja de compartir con la imagen del QR y el mensaje juntos.
 * Computadora: abre el chat del número con el mensaje y deja el QR en el portapapeles (o lo descarga).
 * Cada intento queda PREPARED; «anotar envío» solo declara lo que hizo el empleado (MANUAL_REPORTED).
 */
export function QrWhatsappShare({
  customerId,
  name,
  gym,
  phone,
  qrVersion,
  validUntil,
  planName = null,
  defaultKind,
}: Props) {
  const [kind, setKind] = useState<QrMessageKind>(defaultKind);
  const [body, setBody] = useState(() => qrMessageText(defaultKind, { name, gym, validUntil, planName }));
  const [messageId, setMessageId] = useState<string>();
  const [result, setResult] = useState<Result>();
  const [reported, setReported] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const requestKey = useRef(crypto.randomUUID());
  const qr = useRef<File | null>(null);
  const qrUrl = `/api/customers/${customerId}/qr?v=${qrVersion}`;
  const fileName = `qr-${name.replace(/\s+/g, "-").toLowerCase()}.png`;

  // La imagen se descarga antes del clic: compartir y copiar exigen hacerlo dentro del gesto del usuario.
  useEffect(() => {
    let alive = true;
    fetch(qrUrl, { cache: "no-store" })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (alive && blob) qr.current = new File([blob], fileName, { type: "image/png" });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [qrUrl, fileName]);

  function reset() {
    setMessageId(undefined);
    setResult(undefined);
    setReported(false);
    requestKey.current = crypto.randomUUID();
  }
  function pick(next: QrMessageKind) {
    setKind(next);
    setBody(qrMessageText(next, { name, gym, validUntil, planName }));
    reset();
  }
  function edit(value: string) {
    setBody(value);
    reset();
  }

  // Safari y Firefox leen el archivo después del clic: liberar la URL de inmediato puede descargar un PNG vacío.
  function download(file: File) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.hidden = true;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }
  const prepare = () => prepareQrMessageAction({ customerId, body, requestKey: requestKey.current });

  async function send() {
    setError("");
    const file = qr.current;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && file && navigator.canShare?.({ files: [file], text: body })) {
      const prepared = prepare();
      try {
        await navigator.share({ files: [file], text: body });
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") {
          await prepared;
          return;
        }
        setError("No se pudo abrir la hoja de compartir. Intenta de nuevo.");
        return;
      }
      const done = await prepared;
      if (done.error) {
        setError(done.error);
        return;
      }
      setMessageId(done.id);
      setResult("shared");
      return;
    }
    let copied = false;
    if (file && typeof ClipboardItem !== "undefined") {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": file })]);
        copied = true;
      } catch {
        copied = false;
      }
    }
    start(async () => {
      const done = await prepare();
      if (done.error || !done.link) {
        setError(done.error ?? "No se pudo preparar el mensaje.");
        return;
      }
      window.open(done.link, "_blank", "noopener,noreferrer");
      if (!copied && file) download(file);
      setMessageId(done.id);
      setResult(copied ? "pasted" : "downloaded");
    });
  }

  function report() {
    if (!messageId) return;
    start(async () => {
      const done = await reportQrMessageAction({ id: messageId, customerId });
      if (done.error) {
        setError(done.error);
        return;
      }
      setReported(true);
    });
  }

  return (
    <section className="card record-card qr-share" id="whatsapp" aria-label="Enviar QR por WhatsApp">
      <div className="qr-share-head">
        <Image unoptimized src={qrUrl} alt="Código QR del cliente" width={120} height={120} className="qr-image" />
        <div>
          <h2>
            <MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" /> Enviar QR por WhatsApp
          </h2>
          <p className="record-help">
            Para <strong>{prettyPhone(phone)}</strong>. El mensaje y el QR salen juntos desde tu WhatsApp.
          </p>
          <ul className="qr-share-includes" aria-label="Qué incluye el envío">
            <li>Mensaje listo</li>
            {validUntil && <li>Vigencia</li>}
            <li>QR de acceso</li>
          </ul>
          <div className="segmented" role="group" aria-label="Tipo de mensaje">
            {qrMessageKinds.map((item) => (
              <button
                type="button"
                key={item.value}
                className="segment"
                aria-pressed={kind === item.value}
                onClick={() => pick(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <details className="qr-share-edit">
        <summary>
          <PencilLine size={14} aria-hidden="true" /> Ver o editar el mensaje
        </summary>
        <label className="field">
          <span>Mensaje (puedes editarlo)</span>
          <textarea
            className="input"
            rows={5}
            maxLength={1000}
            value={body}
            onChange={(event) => edit(event.target.value)}
          />
        </label>
      </details>
      <Button type="button" className="qr-share-send" onClick={() => void send()} disabled={pending || !body.trim()}>
        <MessageCircle size={18} aria-hidden="true" /> Enviar por WhatsApp
      </Button>
      {result && (
        <div className="qr-share-result" role="status">
          <p>
            {result === "pasted" ? (
              <ClipboardCheck size={16} aria-hidden="true" />
            ) : result === "downloaded" ? (
              <Download size={16} aria-hidden="true" />
            ) : (
              <MessageCircle size={16} aria-hidden="true" />
            )}{" "}
            {hints[result]}
          </p>
          {reported ? (
            <Pill tone="ok" dot={false}>
              <CheckCircle2 size={14} aria-hidden="true" /> Envío anotado
            </Pill>
          ) : (
            <p className="qr-share-confirm">
              ¿Ya salió?{" "}
              <button type="button" className="record-link" onClick={report} disabled={pending}>
                Sí, anotar envío
              </button>
            </p>
          )}
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
