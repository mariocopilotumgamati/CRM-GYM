import { ThemeToggle } from "@/components/theme-toggle";
import Link from "next/link";
import { AccountSecurityForm } from "@/components/account-security-form";
export default function Recover() {
  return (
    <main className="card record-card" style={{ maxWidth: 560, margin: "2rem auto" }}>
      <ThemeToggle className="theme-floating" />
      <h1>Recuperar acceso</h1>
      <p>
        Usa un código guardado desde Mi cuenta. Cambiará la contraseña y cerrará todas las sesiones. Sin un código
        necesitas el procedimiento administrativo existente.
      </p>
      <AccountSecurityForm recovery />
      <Link href="/login" className="record-link">
        Volver a iniciar sesión
      </Link>
    </main>
  );
}
