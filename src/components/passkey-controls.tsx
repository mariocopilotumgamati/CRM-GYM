"use client";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Fingerprint, LoaderCircle } from "lucide-react";
import { browserSupportsWebAuthn, startRegistration, startAuthentication } from "@simplewebauthn/browser";

const noop = () => () => {};
/** Falso en el servidor y en la primera pintura; verdadero solo si el navegador admite WebAuthn. */
const useWebAuthnSupport = () => useSyncExternalStore(noop, browserSupportsWebAuthn, () => false);

async function post(data: unknown) {
  const r = await fetch("/api/account/passkeys", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const j = await r.json();
  if (!r.ok) throw Error(j.error);
  return j;
}

/** Ingreso con el rostro o la huella que el teléfono ya tiene: la cuenta se identifica sola. */
export function PasskeyLoginButton() {
  const router = useRouter();
  const supported = useWebAuthnSupport();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!supported) return null;
  return (
    <div className="signin-passkey">
      <p className="signin-passkey-or">o</p>
      <button
        type="button"
        className="signin-passkey-button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const options = await post({ action: "start", kind: "LOGIN" });
            const response = await startAuthentication({ optionsJSON: options });
            await post({ action: "finish", response });
            router.replace("/dashboard");
            router.refresh();
          } catch (caught) {
            // Cancelar el cuadro del teléfono no es un error que mostrar.
            if ((caught as Error).name !== "NotAllowedError")
              setError("No se pudo verificar. Entra con tu correo y contraseña.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? (
          <LoaderCircle className="spin" size={17} aria-hidden="true" />
        ) : (
          <Fingerprint size={17} aria-hidden="true" />
        )}
        Entrar con rostro o huella
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Mi cuenta: activar o quitar el rostro o la huella de este dispositivo. */
export function PasskeyControls({ keys = [] }: { keys?: { id: string; name: string }[] }) {
  const router = useRouter();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const supported = useWebAuthnSupport();
  return (
    <section>
      <h2>Entrar con rostro o huella</h2>
      <p>
        Activa este dispositivo desde él mismo: el sistema no guarda tu rostro ni tu huella, solo una llave que el
        dispositivo abre con ellos. Si cambias de dominio del sistema, tendrás que activarlo de nuevo.
      </p>
      <form
        className="record-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            const options = await post({ ...fields, action: "start", kind: "REGISTER" });
            const response = await startRegistration({ optionsJSON: options });
            await post({ action: "finish", response });
            router.refresh();
          } catch {
            setError("No se completó. Usa un dispositivo compatible o accede con contraseña.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Nombre del dispositivo
          <input className="input" name="name" required maxLength={80} defaultValue="Mi teléfono" />
        </label>
        <label>
          Contraseña actual para activarlo
          <input
            className="input"
            type="password"
            name="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </label>
        <button disabled={busy || !supported} className="record-link">
          Activar rostro o huella en este dispositivo
        </button>
      </form>
      {keys.map((k) => (
        <p key={k.id}>
          {k.name}{" "}
          <button
            className="record-link"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await post({ action: "revoke", id: k.id });
                router.refresh();
              } catch {
                setError("No se pudo quitar.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Quitar {k.name}
          </button>
        </p>
      ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
