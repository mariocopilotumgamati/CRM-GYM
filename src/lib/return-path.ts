/** Cabecera interna que el proxy rellena con la ruta pedida; nunca se confía en la que envía el navegador. */
export const RETURN_PATH_HEADER = "x-mg-path";

/**
 * Ruta a la que volver tras iniciar sesión. Solo rutas internas del área de trabajo: nada de otros dominios
 * («//», «/\», esquemas), caracteres de control ni el propio ingreso. Si no es segura devuelve `null`.
 */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length < 2 || value.length > 300) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  if (/^\/(login|recuperar|socio|api|_next)(\/|\?|$)/.test(value)) return null;
  try {
    const url = new URL(value, "http://interno.local");
    if (url.origin !== "http://interno.local") return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}
