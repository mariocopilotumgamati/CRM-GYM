import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";

export type SearchResult = {
  id: string;
  kind: "customer" | "product";
  title: string;
  detail: string;
  href: string;
  whatsappHref?: string;
};

/** Búsqueda de la paleta de comandos. Solo lectura, filtrada por el gimnasio de la sesión; no expone tokens QR. */
export async function globalSearch(ctx: AuthContext, input: unknown): Promise<SearchResult[]> {
  const term = z.string().trim().min(2).max(60).parse(input);
  const words = term.split(/\s+/).slice(0, 4);
  const db = getDb();
  const [customers, products] = await Promise.all([
    db.customer.findMany({
      where: {
        gymId: ctx.gym.id,
        isActive: true,
        AND: words.map((word) => ({
          OR: [
            { firstName: { contains: word, mode: "insensitive" as const } },
            { lastName: { contains: word, mode: "insensitive" as const } },
            { phone: { contains: word } },
            { code: { contains: word, mode: "insensitive" as const } },
          ],
        })),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        code: true,
        phone: true,
        whatsapp: true,
        communicationConsent: true,
      },
      orderBy: { firstName: "asc" },
      take: 6,
    }),
    db.product.findMany({
      where: {
        gymId: ctx.gym.id,
        isActive: true,
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          { sku: { contains: term, mode: "insensitive" } },
          { barcode: term },
        ],
      },
      select: { id: true, name: true, sku: true, price: true },
      orderBy: { name: "asc" },
      take: 4,
    }),
  ]);
  return [
    ...customers.map((c) => ({
      id: c.id,
      kind: "customer" as const,
      title: `${c.firstName} ${c.lastName}`,
      detail: `${c.code} · ${c.phone}`,
      href: `/clientes/${c.id}`,
      ...(c.whatsapp && c.communicationConsent ? { whatsappHref: `/clientes/${c.id}#whatsapp` } : {}),
    })),
    ...products.map((p) => ({
      id: p.id,
      kind: "product" as const,
      title: p.name,
      detail: `${p.sku} · Q ${p.price.toFixed(2)}`,
      href: ctx.user.role === "ADMIN" ? `/inventario/${p.id}` : "/ventas",
    })),
  ];
}
