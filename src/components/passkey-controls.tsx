"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Fingerprint, LoaderCircle, Smartphone, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { browserSupportsWebAuthn, startRegistration, startAuthentication } from "@simplewebauthn/browser";

const noop = () => () => {};
/** Falso en el servidor y en la primera pintura; verdadero solo si el navegador admite WebAuthn. */
const useWebAuthnSupport = () => useSyncExternalStore(noop, browserSupportsWebAuthn, () => false);

/** Marca local (no secreta) de que este dispositivo ya activó rostro o huella: solo cambia qué se ofrece primero. */
const DEVICE_KEY = "mg-passkey-device";
const NUDGE_KEY = "mg-passkey-nudge";
const listeners = new Set<() => void>();
const readFlag = (key: string) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};
const writeFlag = (key: string, on: boolean) => {
  try {
    if (on) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {
    /* sin almacenamiento */
  }
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};
const useFlag = (key: string) =>
  useSyncExternalStore(
    subscribe,
    () => readFlag(key),
    () => false,
  );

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

/**
 * Métodos de ingreso: si este dispositivo ya activó rostro o huella, se ofrece primero y el correo queda como
 * alternativa; si no, el formulario va primero y la huella es la segunda opción.
 */
export function SigninMethods({ children }: { children: ReactNode }) {
  const supported = useWebAuthnSupport();
  const remembered = useFlag(DEVICE_KEY);
  if (!supported) return children;
  if (remembered)
    return (
      <>
        <PasskeyLoginButton primary />
        <p className="signin-passkey-or">o entra con tu correo</p>
        {children}
      </>
    );
  return (
    <>
      {children}
      <PasskeyLoginButton />
    </>
  );
}

/** Ingreso con el rostro o la huella que el teléfono ya tiene: la cuenta se identifica sola. */
export function PasskeyLoginButton({ primary = false }: { primary?: boolean }) {
  const router = useRouter();
  const supported = useWebAuthnSupport();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!supported) return null;
  return (
    <div className="signin-passkey" data-primary={primary || undefined}>
      {!primary && <p className="signin-passkey-or">o</p>}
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
            writeFlag(DEVICE_KEY, true);
            router.replace("/dashboard");
            router.refresh();
          } catch (caught) {
            // Cancelar el cuadro del teléfono no es un error que mostrar.
            if ((caught as Error).name !== "NotAllowedError") {
              const wasActive = readFlag(DEVICE_KEY);
              writeFlag(DEVICE_KEY, false);
              setError(
                wasActive
                  ? "No se reconoció este dispositivo. Entra con tu correo y contraseña y vuelve a activarlo en Mi cuenta."
                  : "Este dispositivo aún no tiene rostro o huella activado. Entra con tu correo y contraseña, y actívalo en Mi cuenta.",
              );
            }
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
        {busy ? "Esperando tu rostro o huella…" : "Entrar con rostro o huella"}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Aviso en Inicio para activar rostro o huella en este dispositivo; se cierra y no vuelve. */
export function PasskeyNudge() {
  const supported = useWebAuthnSupport();
  const active = useFlag(DEVICE_KEY);
  const dismissed = useFlag(NUDGE_KEY);
  if (!supported || active || dismissed) return null;
  return (
    <aside className="passkey-nudge" aria-label="Entrar más rápido">
      <Fingerprint size={20} aria-hidden="true" />
      <p>
        <strong>Entra sin escribir tu contraseña.</strong> Activa el rostro o la huella de este dispositivo en un
        minuto.
      </p>
      <Link href="/cuenta#rostro-huella" className="button button-primary button-sm">
        Activar
      </Link>
      <button type="button" aria-label="Ahora no" onClick={() => writeFlag(NUDGE_KEY, true)}>
        <X size={16} aria-hidden="true" />
      </button>
    </aside>
  );
}

/** Mi cuenta: activar o quitar el rostro o la huella de este dispositivo. */
export function PasskeyControls({ keys = [] }: { keys?: { id: string; name: string; added: string }[] }) {
  const router = useRouter();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const supported = useWebAuthnSupport();
  return (
    <section id="rostro-huella" className="card account-card">
      <header className="account-card-head">
        <span className="account-card-icon" aria-hidden="true">
          <Fingerprint size={20} />
        </span>
        <div>
          <h2>Entrar con rostro o huella</h2>
          <p>
            Activa este dispositivo desde él mismo. El sistema no guarda tu rostro ni tu huella, solo una llave que el
            dispositivo abre con ellos.
          </p>
        </div>
      </header>
      {keys.length > 0 ? (
        <ul className="device-list">
          {keys.map((k) => (
            <li key={k.id}>
              <Smartphone size={18} aria-hidden="true" />
              <span>
                <strong>{k.name}</strong>
                <small>Activado el {k.added}</small>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                aria-label={`Quitar ${k.name}`}
                onClick={() => setRemoving(k)}
              >
                <Trash2 size={14} aria-hidden="true" /> Quitar
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="device-empty">Aún no hay dispositivos activados en tu cuenta.</p>
      )}
      <form
        className="record-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          setBusy(true);
          setError("");
          try {
            const fields = Object.fromEntries(new FormData(form));
            const options = await post({ ...fields, action: "start", kind: "REGISTER" });
            const response = await startRegistration({ optionsJSON: options });
            await post({ action: "finish", response });
            writeFlag(DEVICE_KEY, true);
            form.reset();
            toast.success("Dispositivo activado");
            router.refresh();
          } catch {
            setError("No se completó. Usa un dispositivo compatible o accede con contraseña.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="form-field">
          Nombre del dispositivo
          <input className="input" name="name" required maxLength={80} defaultValue="Mi teléfono" />
        </label>
        <PasswordField
          label="Contraseña actual para activarlo"
          name="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
        <Button type="submit" disabled={busy || !supported}>
          {busy ? (
            <LoaderCircle className="spin" size={16} aria-hidden="true" />
          ) : (
            <Fingerprint size={16} aria-hidden="true" />
          )}
          Activar rostro o huella en este dispositivo
        </Button>
        {!supported && <p className="field-hint">Este navegador no admite rostro o huella.</p>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <p className="field-hint">Si cambias el dominio del sistema, tendrás que activarlo de nuevo.</p>
      </form>
      <ConfirmDialog
        open={removing !== null}
        title={removing ? `¿Quitar ${removing.name}?` : ""}
        body="Ese dispositivo ya no podrá entrar con rostro o huella. Puedes activarlo de nuevo cuando quieras."
        confirmLabel="Quitar dispositivo"
        danger
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const key = removing;
          setRemoving(null);
          if (!key) return;
          setBusy(true);
          try {
            await post({ action: "revoke", id: key.id });
            toast.success("Dispositivo quitado");
            router.refresh();
          } catch {
            setError("No se pudo quitar.");
          } finally {
            setBusy(false);
          }
        }}
      />
    </section>
  );
}
