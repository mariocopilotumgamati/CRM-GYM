import { ThemeToggle } from "@/components/theme-toggle";
import Link from "next/link";
import { ArrowLeft, LifeBuoy } from "lucide-react";
import { AccountSecurityForm } from "@/components/account-security-form";
export default function Recover() {
  return (
    <main className="card account-card recover-card">
      <ThemeToggle className="theme-floating" />
      <header className="account-card-head">
        <span className="account-card-icon" aria-hidden="true">
          <LifeBuoy size={20} />
        </span>
        <div>
          <h1>Recuperar acceso</h1>
          <p>
            Usa un código guardado desde Mi cuenta. Cambiará la contraseña y cerrará todas las sesiones. Sin un código
            necesitas el procedimiento administrativo existente.
          </p>
        </div>
      </header>
      <AccountSecurityForm recovery />
      <Link href="/login" className="record-link">
        <ArrowLeft size={14} aria-hidden="true" />
        Volver a iniciar sesión
      </Link>
    </main>
  );
}
