import { AppError } from "@/lib/errors";

export function applicationOrigin(): string {
  let url: URL;
  try {
    url = new URL(process.env.APP_URL ?? "http://localhost:3000");
  } catch {
    throw new AppError("INVALID_APP_URL", "Revisa la configuración de la URL del sistema.", 503);
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new AppError("INVALID_APP_URL", "Revisa la configuración de la URL del sistema.", 503);
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !loopback) {
    throw new AppError("HTTPS_REQUIRED", "Una instalación web requiere HTTPS.", 503);
  }
  return url.origin;
}

export function assertSameOrigin(origin: string | null): void {
  if (!origin || origin !== applicationOrigin()) {
    throw new AppError("INVALID_ORIGIN", "La solicitud no procede de este sistema.", 403);
  }
}
