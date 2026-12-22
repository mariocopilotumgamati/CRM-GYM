import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy, HSTS } from "@/lib/security/csp";
import { applicationOrigin } from "@/lib/security/origin";
import { RETURN_PATH_HEADER } from "@/lib/return-path";

function httpsOrigin() {
  try {
    return applicationOrigin().startsWith("https:");
  } catch {
    return false;
  }
}

/** CSP con nonce por solicitud (Next.js lo aplica a sus scripts) y HSTS cuando el sistema se publica con HTTPS. */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const https = httpsOrigin();
  const policy = contentSecurityPolicy(nonce, { https, dev: process.env.NODE_ENV === "development" });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);
  // Siempre se sobrescribe: la ruta sale de la solicitud real, no de una cabecera enviada por el navegador.
  requestHeaders.set(RETURN_PATH_HEADER, `${request.nextUrl.pathname}${request.nextUrl.search}`);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  if (https) response.headers.set("Strict-Transport-Security", HSTS);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
