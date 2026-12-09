import { ThemeToggle } from "@/components/theme-toggle";
import { legacyModulesEnabled } from "@/lib/features";
import { PasskeyControls } from "@/components/passkey-controls";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Activity, ShieldCheck, UsersRound } from "lucide-react";
import { PRODUCT_NAME } from "@/lib/product";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  return <main className="login-page"><ThemeToggle className="theme-floating" />
    <section className="login-story" aria-label={`Bienvenido a ${PRODUCT_NAME}`}>
      <Brand large />
      <div className="login-story-content"><span className="eyebrow"><span /> EL MOVIMIENTO EMPIEZA AQUÍ</span><h1>Más enfoque.<br />Más control.<br /><span>Más gimnasio.</span></h1><p>Un espacio para tu equipo.<br />La base para hacer crecer tu gimnasio.</p>
        <div className="login-story-features"><span><ShieldCheck size={18} /> Acceso por roles</span><span><UsersRound size={18} /> Un equipo conectado</span></div>
      </div>
      <div className="login-story-footer"><Activity size={19} /><span>Diseñado para el ritmo de tu gimnasio.</span></div>
      <div className="login-decoration" aria-hidden="true"><span /><span /><span /></div>
    </section>
    <section className="login-panel">
      <div className="login-mobile-brand"><Brand /></div>
      <div className="login-card"><span className="login-overline">BIENVENIDO A {PRODUCT_NAME.toUpperCase()}</span><h2>Tu jornada empieza aquí.</h2><p className="login-intro">Ingresa con tu cuenta para acceder al gimnasio.</p><LoginForm />{legacyModulesEnabled() && <details><summary>Acceder con passkey</summary><PasskeyControls /></details>}<div className="login-help"><span>¿Necesitas acceso?</span><p>Solicita tu cuenta al administrador del gimnasio.</p></div></div>
      <footer className="login-footer"><span>{PRODUCT_NAME} CRM</span><span>Guatemala · GTQ</span></footer>
    </section>
  </main>;
}
