"use client";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { cardCredentialAction } from "@/app/(workspace)/card-actions";
import { Button } from "@/components/ui/button";

type Operation = "ISSUE" | "ROTATE" | "REVOKE";

export function CardCredentialCard({
  id,
  version: initialVersion,
  available: initialAvailable,
  admin,
}: {
  id: string;
  version: number;
  available: boolean;
  admin: boolean;
}) {
  const [version, setVersion] = useState(initialVersion);
  const [available, setAvailable] = useState(initialAvailable);
  const [credential, setCredential] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState<Operation | null>(null);

  async function change(operation: Operation) {
    setPending(true);
    setError("");
    setCredential("");
    setCopied(false);
    try {
      const result = await cardCredentialAction({ customerId: id, version, operation });
      if (result.error || result.version === undefined) {
        setError(result.error ?? "No se pudo actualizar la tarjeta.");
        return;
      }
      setVersion(result.version);
      setAvailable(operation !== "REVOKE");
      setCredential(result.credential ?? "");
    } catch {
      setError("No se pudo confirmar la operación. Recarga para comprobar su estado.");
    } finally {
      setPending(false);
    }
  }

  async function copyCredential() {
    try {
      await navigator.clipboard.writeText(credential);
      setCopied(true);
      setError("");
    } catch {
      setError("No se pudo copiar. Selecciona el código y cópialo manualmente.");
    }
  }

  return (
    <section className="card record-card">
      <h2>Tarjeta de acceso</h2>
      <p className="record-help">
        La tarjeta usa un código aleatorio opaco. El sistema guarda solo su hash; no registres un DPI ni datos
        personales en la tarjeta.
      </p>
      {available ? (
        <>
          <p>Tarjeta activa. Su código no se puede volver a consultar.</p>
          {admin && (
            <div className="qr-actions">
              <Button variant="outline" type="button" disabled={pending} onClick={() => setAsking("ROTATE")}>
                Rotar tarjeta
              </Button>
              <Button variant="outline" type="button" disabled={pending} onClick={() => setAsking("REVOKE")}>
                Revocar tarjeta
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          {admin || version === 0 ? (
            <Button type="button" disabled={pending} onClick={() => void change("ISSUE")}>
              {pending ? "Generando…" : "Emitir tarjeta"}
            </Button>
          ) : (
            <p>Solicita al administrador que emita una nueva tarjeta.</p>
          )}
        </>
      )}
      {credential && (
        <div className="record-form">
          <p className="record-help">Copia este código ahora y prográmalo en la tarjeta. No se volverá a mostrar.</p>
          <label className="form-field">
            Código de tarjeta
            <input className="input" readOnly value={credential} onFocus={(event) => event.currentTarget.select()} />
          </label>
          <Button type="button" variant="outline" onClick={() => void copyCredential()}>
            {copied ? "Copiado" : "Copiar código"}
          </Button>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={asking !== null}
        title={asking === "REVOKE" ? "¿Revocar la tarjeta?" : "¿Rotar la tarjeta?"}
        body={
          asking === "REVOKE"
            ? "La tarjeta dejará de permitir ingresos de inmediato. Puedes emitir otra después."
            : "La tarjeta actual dejará de funcionar de inmediato y tendrás que programar la nueva."
        }
        confirmLabel={asking === "REVOKE" ? "Revocar tarjeta" : "Rotar tarjeta"}
        danger
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          const operation = asking;
          setAsking(null);
          if (operation) void change(operation);
        }}
      />
    </section>
  );
}
