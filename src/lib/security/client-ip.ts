import { isIP } from "node:net";

/** Expande una IPv6 y conserva el prefijo /64: rotar direcciones dentro de una misma red no evade el límite. */
function ipv6Prefix(address: string): string | null {
  const [head, tail = ""] = address.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  if (right.some((part) => part.includes(".")) || left.some((part) => part.includes("."))) return null;
  const groups = address.includes("::")
    ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right]
    : left;
  if (groups.length !== 8) return null;
  return `${groups
    .slice(0, 4)
    .map((group) => group.padStart(4, "0"))
    .join(":")}::/64`;
}

/**
 * IP del cliente solo cuando la pone un proxy de confianza; si no, null (nunca se confía en una cabecera del navegador).
 * Vercel reescribe x-forwarded-for: se toma la primera. Con TRUSTED_IP_HEADER (proxy propio) se toma la última,
 * que es la que agrega ese proxy.
 */
export function clientIp(
  headers: Headers,
  env: { VERCEL?: string; TRUSTED_IP_HEADER?: string; [name: string]: string | undefined } = process.env,
): string | null {
  const custom = env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  const name = custom || (env.VERCEL === "1" ? "x-forwarded-for" : "");
  if (!name || !/^[a-z0-9-]{1,64}$/.test(name)) return null;
  const values = (headers.get(name) ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const raw = (custom ? values.at(-1) : values[0]) ?? "";
  const version = isIP(raw);
  if (version === 4) return raw;
  if (version === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(raw);
    return mapped ? mapped[1] : ipv6Prefix(raw.toLowerCase());
  }
  return null;
}
