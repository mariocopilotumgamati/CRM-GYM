"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { startRegistration, startAuthentication } from "@simplewebauthn/browser";
export function PasskeyControls({
  register = false,
  keys = [],
}: {
  register?: boolean;
  keys?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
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
  return (
    <section>
      <h2>{register ? "Mis passkeys" : "Entrar con passkey"}</h2>
      <form
        className="record-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            const options = await post({ ...fields, action: "start", kind: register ? "REGISTER" : "LOGIN" });
            const response = register
              ? await startRegistration({ optionsJSON: options })
              : await startAuthentication({ optionsJSON: options });
            await post({ action: "finish", response });
            router.replace(register ? "/cuenta" : "/dashboard");
            router.refresh();
          } catch {
            setError("No se completó. Usa un dispositivo compatible o accede con contraseña.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {register ? (
          <>
            <label>
              Nombre de la passkey
              <input className="input" name="name" required maxLength={80} />
            </label>
            <label>
              Contraseña actual para registrar
              <input
                className="input"
                type="password"
                name="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </label>
          </>
        ) : (
          <label>
            Gimnasio de la passkey
            <input className="input" name="gymSlug" required maxLength={80} />
          </label>
        )}
        <button disabled={busy} className="record-link">
          {register ? "Registrar passkey" : "Usar passkey"}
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
                setError("No se pudo revocar.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Revocar {k.name}
          </button>
        </p>
      ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
