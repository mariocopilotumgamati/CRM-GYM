"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { prepareQrMessageAction } from "@/app/(workspace)/clientes/[id]/whatsapp-actions";
import { messageTemplates, messageText, type MessageTemplateKey } from "@/lib/message-templates";
import { prettyPhone } from "@/lib/whatsapp";

export type QuickSendTarget = {
  id: string;
  name: string;
  whatsapp: string;
  endDate?: string | null;
  template?: MessageTemplateKey;
};

/** Panel de envío rápido: prepara el mensaje (PREPARED) y abre wa.me; enviar sigue siendo manual. */
export function WhatsAppQuickSend({
  target,
  gym,
  today,
  onClose,
}: {
  target: QuickSendTarget;
  gym: string;
  today: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const text = (key: MessageTemplateKey) =>
    messageText(key, { name: target.name, gym, endDate: target.endDate, today });
  const [template, setTemplate] = useState<MessageTemplateKey>(target.template ?? "greeting");
  const [body, setBody] = useState(() => text(target.template ?? "greeting"));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const requestKey = useRef(crypto.randomUUID());

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  function change(value: string) {
    setBody(value);
    setError("");
    requestKey.current = crypto.randomUUID();
  }
  function send() {
    setError("");
    // La pestaña se abre dentro del clic; después de esperar al servidor el navegador la bloquearía.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    start(async () => {
      const result = await prepareQrMessageAction({ customerId: target.id, body, requestKey: requestKey.current });
      if (result.error || !result.link) {
        tab?.close();
        setError(result.error ?? "No se pudo preparar el mensaje.");
        return;
      }
      if (tab) tab.location.replace(result.link);
      else window.location.assign(result.link);
      dialog.current?.close();
      toast.success("Mensaje preparado y registrado en Mensajes. Presiona Enviar en WhatsApp.");
    });
  }

  return (
    <dialog
      ref={dialog}
      className="drawer drawer-narrow"
      aria-label={`Mensaje de WhatsApp para ${target.name}`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="drawer-form">
        <header className="drawer-header">
          <div>
            <h2>{target.name}</h2>
            <p>WhatsApp {prettyPhone(target.whatsapp)}</p>
          </div>
          <button
            type="button"
            className="drawer-close"
            onClick={() => dialog.current?.close()}
            aria-label="Cerrar panel"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="drawer-scroll">
          <div className="chips" role="group" aria-label="Plantilla del mensaje">
            {messageTemplates.map((item) => (
              <button
                type="button"
                key={item.value}
                className="chip"
                aria-pressed={template === item.value}
                onClick={() => {
                  setTemplate(item.value);
                  change(text(item.value));
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Mensaje (puedes editarlo)</span>
            <textarea
              className="input quick-send-text"
              rows={7}
              maxLength={1000}
              value={body}
              onChange={(event) => change(event.target.value)}
            />
          </label>
          <p className="record-help">Se abre tu WhatsApp con el texto escrito; el sistema no envía nada solo.</p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="drawer-footer">
          <Button type="button" onClick={send} disabled={pending || !body.trim()}>
            <MessageCircle size={16} aria-hidden="true" /> Abrir WhatsApp
          </Button>
        </footer>
      </div>
    </dialog>
  );
}

/** Botón con su propio panel, para listas renderizadas en el servidor. */
export function WhatsAppQuickSendButton({
  target,
  gym,
  today,
  className,
  label = "WhatsApp",
}: {
  target: QuickSendTarget;
  gym: string;
  today: string;
  className: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => setOpen(true)}
        aria-label={`WhatsApp para ${target.name}`}
      >
        <MessageCircle size={16} aria-hidden="true" /> {label}
      </button>
      {open && <WhatsAppQuickSend target={target} gym={gym} today={today} onClose={() => setOpen(false)} />}
    </>
  );
}
