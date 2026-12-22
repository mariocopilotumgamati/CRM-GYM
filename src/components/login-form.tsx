"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { loginAction } from "@/app/login/actions";

export function LoginForm({ returnTo }: { returnTo?: string | null }) {
  const [state, formAction, pending] = useActionState(loginAction, {});
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={formAction} className="signin-form">
      {returnTo && <input type="hidden" name="volver" value={returnTo} />}
      <div>
        <label htmlFor="email">Correo electrónico</label>
        <input
          id="email"
          name="email"
          type="email"
          className="signin-input"
          placeholder="tu@correo.com"
          required
          maxLength={254}
          autoComplete="username"
          spellCheck={false}
          autoCapitalize="none"
        />
      </div>
      <div>
        <label htmlFor="password">Contraseña</label>
        <div className="signin-password">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            className="signin-input"
            placeholder="Ingresa tu contraseña"
            required
            maxLength={128}
            autoComplete="current-password"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={showPassword}
          >
            {showPassword ? (
              <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Eye size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="signin-submit" disabled={pending}>
        {pending && <LoaderCircle className="spin" size={17} aria-hidden="true" />}
        {pending ? "Verificando acceso…" : "Iniciar sesión"}
      </button>
      <Link href="/recuperar" className="signin-recover">
        Recuperar acceso con código
      </Link>
    </form>
  );
}
