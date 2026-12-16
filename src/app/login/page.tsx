import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck, UsersRound } from "lucide-react";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { PasskeyControls } from "@/components/passkey-controls";
import { ThemeToggle } from "@/components/theme-toggle";
import { getSession } from "@/lib/auth/session";
import { legacyModulesEnabled } from "@/lib/features";
import { PRODUCT_NAME } from "@/lib/product";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  return (
    <main className="signin">
      <section className="signin-story" aria-label={`Bienvenido a ${PRODUCT_NAME}`}>
        <div className="signin-panel">
          <Brand large />
          <div>
            <h2 className="signin-headline">
              Más enfoque.
              <br />
              Más control.
              <br />
              Más gestión.
            </h2>
            <p className="signin-tagline">Un espacio moderno para administrar tu negocio y tu equipo.</p>
          </div>
          <ul className="signin-pills">
            <li>
              <ShieldCheck size={15} strokeWidth={1.75} aria-hidden="true" /> Acceso por roles
            </li>
            <li>
              <UsersRound size={15} strokeWidth={1.75} aria-hidden="true" /> Equipo conectado
            </li>
          </ul>
        </div>
      </section>
      <section className="signin-access">
        <ThemeToggle className="signin-theme" />
        <div className="signin-box">
          <div className="signin-mobile-brand">
            <Brand />
          </div>
          <header>
            <h1>Inicia sesión</h1>
            <p>Ingresa con tu cuenta para continuar.</p>
          </header>
          <LoginForm />
          {legacyModulesEnabled() && (
            <details>
              <summary>Acceder con passkey</summary>
              <PasskeyControls />
            </details>
          )}
        </div>
      </section>
    </main>
  );
}
