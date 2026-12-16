import "server-only";
import type { Prisma } from "@/generated/prisma/client";

export const DIRECTORY_FILTERS = ["all", "today", "novisit", "active", "expiring", "pending", "inactive"] as const;
export type DirectoryFilter = (typeof DIRECTORY_FILTERS)[number];
export const DIRECTORY_VIEWS = ["table", "cards", "board"] as const;
export type DirectoryView = (typeof DIRECTORY_VIEWS)[number];
export const DIRECTORY_PAGE_SIZE = 50;

const DAY = 86400000;
/** Fecha civil guardada como DATE (medianoche UTC). */
const civil = (day: string, offset = 0) => new Date(new Date(`${day}T00:00:00Z`).getTime() + offset * DAY);
/** Inicio del día civil en Guatemala (UTC−6) para instantes como createdAt. */
const localStart = (day: string, offset = 0) => new Date(civil(day, offset).getTime() + 6 * 3600000);

/**
 * Busca por cada palabra en nombres, apellidos y código (todas deben aparecer: «Juan Pérez»),
 * y por dígitos en teléfono y WhatsApp aunque se escriban con espacios o guiones («5512 3456»).
 */
export function searchWhere(q: string): Prisma.CustomerWhereInput | undefined {
  const words = q.trim().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return undefined;
  const word = (value: string): Prisma.CustomerWhereInput => {
    const digits = value.replace(/\D/g, "");
    return {
      OR: [
        ...(["firstName", "middleName", "lastName", "secondLastName", "code"] as const).map((key) => ({
          [key]: { contains: value, mode: "insensitive" as const },
        })),
        ...(digits.length >= 3 ? [{ phone: { contains: digits } }, { whatsapp: { contains: digits } }] : []),
      ],
    };
  };
  const digits = q.replace(/[\s()+.-]/g, "");
  return {
    OR: [
      { AND: words.map(word) },
      ...(/^\d{4,}$/.test(digits) ? [{ phone: { contains: digits } }, { whatsapp: { contains: digits } }] : []),
    ],
  };
}

/** Mismas reglas que el estado mostrado en cada fila (ver la página de Clientes). */
export function filterWhere(filter: DirectoryFilter, today: string): Prisma.CustomerWhereInput {
  const live = { status: "ACTIVE" as const, startDate: { lte: civil(today) }, endDate: { gte: civil(today) } };
  const pending = { status: "PENDING" as const, endDate: { gte: civil(today) } };
  switch (filter) {
    case "today":
      return { createdAt: { gte: localStart(today) } };
    case "active":
      return { memberships: { some: live } };
    // Como la fila: manda la vigencia más lejana; otra membresía vigente más larga la deja «Vigente».
    case "expiring":
      return {
        AND: [
          { memberships: { some: { ...live, endDate: { gte: civil(today), lte: civil(today, 7) } } } },
          { memberships: { none: { ...live, endDate: { gt: civil(today, 7) } } } },
        ],
      };
    case "pending":
      return { AND: [{ memberships: { none: live } }, { memberships: { some: pending } }] };
    case "inactive":
      return { AND: [{ memberships: { none: live } }, { memberships: { none: pending } }] };
    // Vigente sin visitas desde hace 14 días (o nunca).
    case "novisit":
      return {
        AND: [
          { memberships: { some: live } },
          { attendance: { none: { createdAt: { gte: localStart(today, -14) } } } },
        ],
      };
    default:
      return {};
  }
}

export function parseDirectoryParams(params: {
  q?: string;
  status?: string;
  filter?: string;
  view?: string;
  page?: string;
}) {
  const filter = (DIRECTORY_FILTERS as readonly string[]).includes(params.filter ?? "")
    ? (params.filter as DirectoryFilter)
    : "all";
  const view = (DIRECTORY_VIEWS as readonly string[]).includes(params.view ?? "")
    ? (params.view as DirectoryView)
    : "table";
  const page = Math.min(Math.max(1, Math.floor(Number(params.page) || 1)), 10000);
  return { q: (params.q ?? "").trim().slice(0, 100), archived: params.status === "archived", filter, view, page };
}
