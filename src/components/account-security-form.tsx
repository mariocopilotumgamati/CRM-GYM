"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, EyeOff, KeyRound, LoaderCircle, Ticket } from "lucide-react";
import { toast } from "sonner";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";

type Mode = "password" | "codes";

export function AccountSecurityForm({ recovery = false }: { recovery?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("password");
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [codes, setCodes] = useState<string[]>([]);
  const changingPassword = recovery || mode === "password";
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
          <PasswordField label="Código de recuperación" name="code" required autoComplete="off" maxLength={43} />
        </>
      ) : (
        <>
          <fieldset className="account-segmented">
            <legend>Operación de seguridad</legend>
            {(
              [
                ["password", "Cambiar contraseña", KeyRound],
                ["codes", "Códigos de recuperación", Ticket],
              ] as const
            ).map(([value, label, Icon]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="mode"
                  value={value}
                  checked={mode === value}
                  onChange={() => {
                    setMode(value);
                    setMessage("");
                  }}
                />
                <span>
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </span>
              </label>
            ))}
          </fieldset>
          <PasswordField
            label="Contraseña actual"
            name="currentPassword"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </>
      )}
      {changingPassword && (
        <PasswordField
          label="Nueva contraseña"
          hint="Entre 12 y 128 caracteres. Al cambiarla se cierran todas tus sesiones."
          name="newPassword"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
        />
      )}
      {!changingPassword && (
        <p className="field-hint">
          Se generan 5 códigos para recuperar tu acceso sin administrador ni correo. Los anteriores quedan revocados.
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy && <LoaderCircle className="spin" size={16} aria-hidden="true" />}
        {busy
          ? "Procesando…"
          : recovery
            ? "Recuperar acceso"
            : mode === "password"
              ? "Cambiar contraseña"
              : "Generar códigos"}
      </Button>
      {message && (
        <p role="status" className={codes.length ? "field-hint" : "form-error"}>
          {message}
        </p>
      )}
      {codes.length > 0 && (
        <div className="recovery-codes no-print">
          <p className="field-hint">Solo se muestran una vez. Cada recuperación revoca todos los códigos y sesiones.</p>
          <ul>
            {codes.map((code) => (
              <li key={code}>
                <code>{code}</code>
              </li>
            ))}
          </ul>
          <div className="account-actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                void navigator.clipboard
                  .writeText(codes.join("\n"))
                  .then(() => toast.success("Códigos copiados"))
                  .catch(() => toast.error("No se pudo copiar"))
              }
            >
              <Copy size={14} aria-hidden="true" /> Copiar todos
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setCodes([])}>
              <EyeOff size={14} aria-hidden="true" /> Ocultar códigos
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
