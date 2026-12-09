import { notFound } from "next/navigation";

/** Rutinas, clases, portal del socio, promociones y passkeys: ocultos y bloqueados, sin borrar datos. */
export const legacyModulesEnabled = () => process.env.ENABLE_LEGACY_MODULES === "true";
export const MODULE_DISABLED = "Esta función está desactivada.";
export function requireLegacyModules() {
  if (!legacyModulesEnabled()) notFound();
}
