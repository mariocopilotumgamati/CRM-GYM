import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Boxes, QrCode, Wallet } from "lucide-react";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { SigninMethods } from "@/components/passkey-controls";
import { ThemeToggle } from "@/components/theme-toggle";
import { getSession } from "@/lib/auth/session";
import { PRODUCT_NAME } from "@/lib/product";
import { safeReturnPath } from "@/lib/return-path";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ volver?: string | string[] }> }) {
  const back = safeReturnPath((await searchParams).volver);
  const session = await getSession();
  if (session) redirect(back ?? "/dashboard");

  return (
    <main className="signin">
      <section className="signin-story" aria-label={`Bienvenido a ${PRODUCT_NAME}`}>
        <div className="signin-panel">
          <Brand large />
          <div>
            <h2 className="signin-headline">
              Tu gimnasio,
              <br />
              siempre bajo control.
            </h2>
            <p className="signin-tagline">Socios, cobros y ventas en un solo lugar, para ti y tu equipo.</p>
          </div>
          <ul className="signin-features">
            <li>
              <QrCode size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>
                <strong>Entrada con QR</strong>
                Valida la membresía en segundos.
              </span>
            </li>
            <li>
              <Wallet size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>
                <strong>Cobros y caja al día</strong>
                Pagos, turnos y cierres en un lugar.
              </span>
            </li>
            <li>
              <Boxes size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>
                <strong>Ventas e inventario</strong>
                Vende y controla tus existencias.
              </span>
            </li>
          </ul>
        </div>
      </section>
      <section className="signin-access">
        <ThemeToggle className="signin-theme" />
        <div className="signin-mobile-hero">
          <Brand large />
          <p>Tu gimnasio, siempre bajo control.</p>
        </div>
        <div className="signin-box">
          <header>
            <h1>Inicia sesión</h1>
            <p>Entra con tu cuenta para continuar.</p>
          </header>
          <SigninMethods>
            <LoginForm returnTo={back} />
          </SigninMethods>
        </div>
      </section>
    </main>
  );
}
