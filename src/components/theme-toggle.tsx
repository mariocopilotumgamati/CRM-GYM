"use client";

import { Moon, Sun } from "lucide-react";

/** La preferencia se guarda solo en este navegador; los iconos se alternan por CSS. */
export function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("theme", next);
  } catch {
    /* Sin almacenamiento solo dura esta visita. */
  }
}
export function ThemeToggle({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      className={`theme-toggle no-print ${className}`}
      onClick={toggleTheme}
      aria-label="Cambiar tema claro u oscuro"
      title="Tema claro u oscuro"
    >
      <Moon size={18} strokeWidth={1.75} className="moon" aria-hidden="true" />
      <Sun size={18} strokeWidth={1.75} className="sun" aria-hidden="true" />
    </button>
  );
}
