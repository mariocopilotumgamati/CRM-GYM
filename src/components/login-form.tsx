"use client";
import Link from "next/link";

import { useActionState, useState } from "react";
import { Eye, EyeOff, LoaderCircle, LockKeyhole, LogIn } from "lucide-react";
import { loginAction } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, {});
  const [showPassword, setShowPassword] = useState(false);

  return <form action={formAction} className="login-form">
    <div className="form-field">
      <label htmlFor="gymSlug">Identificador del gimnasio</label>
      <Input id="gymSlug" name="gymSlug" defaultValue="master-gym" required minLength={1} maxLength={80} autoComplete="organization" spellCheck={false} autoCapitalize="none" />
    </div>
    <div className="form-field">
      <label htmlFor="email">Correo electrónico</label>
      <Input id="email" name="email" type="email" placeholder="tu@correo.com" required maxLength={254} autoComplete="username" spellCheck={false} autoCapitalize="none" />
    </div>
    <div className="form-field">
      <label htmlFor="password">Contraseña</label>
      <div className="password-field">
        <Input id="password" name="password" type={showPassword ? "text" : "password"} placeholder="Ingresa tu contraseña" required maxLength={128} autoComplete="current-password" />
        <button className="password-toggle" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword}>
          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    <Button type="submit" className="login-submit" disabled={pending}>
      {pending ? <LoaderCircle className="spin" size={18} /> : <LogIn size={18} />}
      {pending ? "Verificando acceso…" : "Iniciar sesión"}
    </Button>
    <p className="login-security"><LockKeyhole size={14} aria-hidden="true" /> Acceso privado para el equipo del gimnasio</p>
    <Link href="/recuperar" className="record-link">Recuperar acceso con código</Link>
  </form>;
}
