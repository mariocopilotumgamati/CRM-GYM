/**
 * Política de contenido por solicitud. Los scripts solo corren con el nonce de la respuesta ('strict-dynamic' permite
 * los fragmentos que esos scripts cargan). Los estilos admiten 'unsafe-inline' porque React, las gráficas y los avisos
 * usan atributos style, que un nonce no cubre.
 */
export function contentSecurityPolicy(nonce: string, { https, dev }: { https: boolean; dev: boolean }): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // En http (red local o localhost) forzar https rompería los recursos.
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/** Un año, sin subdominios ni preload: no afecta otros sitios del dominio del cliente. */
export const HSTS = "max-age=31536000";
