"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
export function AccountSecurityForm({ recovery = false }: { recovery?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [codes, setCodes] = useState<string[]>([]);
  return (
    <form
      className="record-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        setBusy(true);
        setMessage("");
        setCodes([]);
        try {
          const data = Object.fromEntries(new FormData(form));
          const response = await fetch("/api/account/security", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...data, ...(recovery ? { mode: "recover" } : {}) }),
          });
          const result = await response.json();
          if (!response.ok) {
            setMessage(result.error);
            return;
          }
          form.reset();
          if (result.codes?.length) {
            setCodes(result.codes);
            setMessage(
              "Códigos nuevos guardados. Los anteriores quedaron revocados; copia estos ahora y guárdalos fuera del equipo.",
            );
          } else {
            router.replace("/login");
            router.refresh();
          }
        } catch {
          setMessage("No se pudo completar. Comprueba tu conexión.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {recovery ? (
        <>
          <label>
            Correo
            <input className="input" name="email" type="email" required maxLength={254} />
          </label>
          <label>
            Código de recuperación
            <input className="input" name="code" type="password" required autoComplete="off" maxLength={43} />
          </label>
        </>
      ) : (
        <>
          <label>
            Operación
            <select aria-label="Operación de seguridad" className="input" name="mode">
              <option value="password">Cambiar contraseña</option>
              <option value="codes">Generar 5 códigos de recuperación</option>
            </select>
          </label>
          <label>
            Contraseña actual
            <input
              className="input"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </label>
        </>
      )}
      <label>
        Nueva contraseña (12–128 caracteres; dejar vacía al generar códigos)
        <input
          className="input"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required={recovery}
        />
      </label>
      <button className="record-link" disabled={busy}>
        {busy ? "Procesando…" : recovery ? "Recuperar acceso" : "Guardar seguridad"}
      </button>
      {message && <p role="status">{message}</p>}
      {codes.length > 0 && (
        <div className="no-print">
          <p>Solo se muestran una vez. Cada recuperación revoca todos los códigos y sesiones.</p>
          {codes.map((code) => (
            <p key={code} style={{ overflowWrap: "anywhere" }}>
              <code>{code}</code>
            </p>
          ))}
          <button type="button" onClick={() => setCodes([])}>
            Ocultar códigos
          </button>
        </div>
      )}
    </form>
  );
}
