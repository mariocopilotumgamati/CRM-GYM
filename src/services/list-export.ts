import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { csvCell } from "@/lib/report-filters";
import { civilDate, effectiveStatus, membershipLabels, todayGuatemala } from "@/lib/membership-rules";
import { assertAdmin } from "@/lib/auth/roles";
import { formatPhone } from "@/lib/format";
import { buildXlsx } from "@/lib/xlsx";

const BATCH = 500;
const line = (cells: string[]) => cells.map(csvCell).join(",") + "\r\n";
/** Fechas como DD/MM/AAAA (Excel en español las reconoce como fecha) y horas de 24 h, en hora de Guatemala. */
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const day = (d: Date) => dmy(d.toISOString().slice(0, 10));
const gt = (d: Date) => dmy(d.toLocaleDateString("sv-SE", { timeZone: "America/Guatemala" }));
const hour = (d: Date) =>
  d.toLocaleTimeString("es-GT", { timeZone: "America/Guatemala", hour: "2-digit", minute: "2-digit", hour12: false });
/** «(+502) 5555 1234»: un «+» inicial haría que csvCell le anteponga un apóstrofo contra fórmulas. */
const phone = (value: string) => (value ? formatPhone(value).replace(/^\+(\d+) /, "(+$1) ") : "");
export const EXPORT_KINDS = ["customers", "products", "expenses", "payments"] as const;
const methodLabel = (m: string) => (m === "CASH" ? "Efectivo" : "Transferencia");

/** Exportaciones de listas para ADMIN. Solo lectura, por lotes, sin evidencias ni tokens. La primera fila es el encabezado. */
export async function* listRows(ctx: AuthContext, kind: string, params: URLSearchParams): AsyncGenerator<string[]> {
  assertAdmin(ctx, "Solo ADMIN puede exportar listas.");
  const type = z.enum(EXPORT_KINDS).parse(kind);
  const db = getDb();
  const today = todayGuatemala();
  const from = civilDate.parse(params.get("from") ?? `${today.slice(0, 7)}-01`),
    to = civilDate.parse(params.get("to") ?? today);
  const range = {
    gte: new Date(`${from}T00:00:00-06:00`),
    lt: new Date(new Date(`${to}T00:00:00-06:00`).getTime() + 86400000),
  };
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const pay = {
    status: z.enum(["PENDING", "CONFIRMED", "REJECTED"]).safeParse(params.get("status")).data,
    method: z.enum(["CASH", "TRANSFER"]).safeParse(params.get("method")).data,
  };
  const stockFilter = z
    .enum(["all", "active", "inactive", "low"])
    .catch("all")
    .parse(params.get("f") ?? "all");
  const cat = (params.get("cat") ?? "").trim().slice(0, 80);
  // Selección en pantalla: solo esos socios, siempre dentro del gimnasio de la sesión.
  const ids = (params.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100);
  let cursor: string | undefined,
    total = 0;
  if (type === "customers")
    yield [
      "Código",
      "Nombre",
      "Teléfono",
      "WhatsApp",
      "Contacto de emergencia",
      "Teléfono de emergencia",
      "Estado",
      "Membresía",
      "Vence",
      "Fecha de alta",
    ];
  if (type === "products")
    yield [
      "SKU",
      "Nombre",
      "Categoría",
      "Costo (GTQ)",
      "Precio (GTQ)",
      "Stock físico",
      "Reservado",
      "Stock mínimo",
      "Activo",
    ];
  if (type === "expenses")
    yield ["Fecha de pago", "Categoría", "Descripción", "Importe (GTQ)", "Método", "Estado", "Motivo de anulación"];
  if (type === "payments")
    yield ["Fecha", "Hora", "Código", "Cliente", "Plan", "Método", "Referencia", "Importe (GTQ)", "Estado", "Registró"];
  for (;;) {
    const page = {
      take: BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    };
    let rows: { id: string; cells: string[] }[] = [];
    let fetched: string[] = [];
    if (type === "customers") {
      const found = await db.customer.findMany({
        ...page,
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
        where: {
          gymId: ctx.gym.id,
          ...(ids.length ? { id: { in: ids } } : {}),
          ...(params.get("status") === "archived"
            ? { isActive: false }
            : params.get("status") === "active"
              ? { isActive: true }
              : {}),
          ...(q
            ? {
                OR: [
                  { firstName: { contains: q, mode: "insensitive" } },
                  { lastName: { contains: q, mode: "insensitive" } },
                  { phone: { contains: q } },
                  { code: { contains: q, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          memberships: {
            where: { status: { not: "CANCELLED" } },
            orderBy: { endDate: "desc" },
            take: 1,
            select: { status: true, planName: true, endDate: true },
          },
        },
      });
      fetched = found.map((c) => c.id);
      rows = found.map((c) => {
        const m = c.memberships[0];
        return {
          id: c.id,
          cells: [
            c.code,
            `${c.firstName} ${c.lastName}`,
            phone(c.phone),
            phone(c.whatsapp),
            c.emergencyContactName,
            phone(c.emergencyContactPhone),
            c.isActive ? "Activo" : "Archivado",
            m ? `${m.planName} (${membershipLabels[effectiveStatus(m.status, m.endDate)]})` : "Sin membresía",
            m ? day(m.endDate) : "",
            gt(c.createdAt),
          ],
        };
      });
    } else if (type === "products") {
      const found = await db.product.findMany({
        ...page,
        orderBy: [{ category: "asc" }, { name: "asc" }, { id: "asc" }],
        where: {
          gymId: ctx.gym.id,
          ...(cat ? { category: cat } : {}),
          ...(stockFilter === "active" ? { isActive: true } : stockFilter === "inactive" ? { isActive: false } : {}),
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { sku: { contains: q, mode: "insensitive" } },
                  { barcode: q },
                ],
              }
            : {}),
        },
      });
      fetched = found.map((p) => p.id);
      rows = found
        .filter((p) => stockFilter !== "low" || p.stock - p.reservedStock <= p.minimumStock)
        .map((p) => ({
          id: p.id,
          cells: [
            p.sku,
            p.name,
            p.category,
            p.cost.toFixed(2),
            p.price.toFixed(2),
            String(p.stock),
            String(p.reservedStock),
            String(p.minimumStock),
            p.isActive ? "Sí" : "No",
          ],
        }));
    } else if (type === "expenses") {
      const found = await db.expense.findMany({
        ...page,
        orderBy: [{ paidAt: "asc" }, { id: "asc" }],
        where: { gymId: ctx.gym.id, paidAt: range },
      });
      fetched = found.map((e) => e.id);
      rows = found.map((e) => ({
        id: e.id,
        cells: [
          gt(e.paidAt),
          e.category,
          e.description,
          e.amount.toFixed(2),
          methodLabel(e.method),
          e.voidedAt ? "Anulado" : "Vigente",
          e.voidReason ?? "",
        ],
      }));
    } else {
      const found = await db.payment.findMany({
        ...page,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        where: {
          gymId: ctx.gym.id,
          createdAt: range,
          ...(pay.status ? { status: pay.status } : {}),
          ...(pay.method ? { method: pay.method } : {}),
          ...(q
            ? {
                membership: {
                  customer: {
                    OR: [
                      { firstName: { contains: q, mode: "insensitive" } },
                      { lastName: { contains: q, mode: "insensitive" } },
                      { code: { contains: q, mode: "insensitive" } },
                    ],
                  },
                },
              }
            : {}),
        },
        include: {
          membership: {
            select: { planName: true, customer: { select: { firstName: true, lastName: true, code: true } } },
          },
          recordedBy: { select: { name: true } },
        },
      });
      fetched = found.map((p) => p.id);
      rows = found.map((p) => ({
        id: p.id,
        cells: [
          gt(p.createdAt),
          hour(p.createdAt),
          p.membership.customer.code,
          `${p.membership.customer.firstName} ${p.membership.customer.lastName}`,
          p.membership.planName,
          methodLabel(p.method),
          p.reference ?? "",
          p.amount.toFixed(2),
          ({ CONFIRMED: "Confirmado", PENDING: "Pendiente", REJECTED: "Rechazado" } as Record<string, string>)[
            p.status
          ] ?? p.status,
          p.recordedBy.name,
        ],
      }));
    }
    for (const row of rows) yield row.cells;
    total += rows.length;
    if (fetched.length < BATCH) break;
    cursor = fetched[fetched.length - 1];
  }
  await db.auditLog.create({
    data: {
      gymId: ctx.gym.id,
      actorId: ctx.user.id,
      action: "LIST_EXPORTED",
      entity: "Export",
      entityId: type,
      metadata: { kind: type, rows: total },
    },
  });
}

/** CSV para otros sistemas: UTF-8 con BOM (Excel lo abre con acentos) y comillas en cada celda. */
export async function* listCsv(ctx: AuthContext, kind: string, params: URLSearchParams): AsyncGenerator<string> {
  yield "﻿";
  for await (const row of listRows(ctx, kind, params)) yield line(row);
}

const SHEETS: Record<(typeof EXPORT_KINDS)[number], { title: string; money: number[]; integer: number[] }> = {
  customers: { title: "Socios", money: [], integer: [] },
  products: { title: "Productos", money: [3, 4], integer: [5, 6, 7] },
  expenses: { title: "Gastos", money: [3], integer: [] },
  payments: { title: "Pagos", money: [7], integer: [] },
};

/** La misma lista como libro de Excel con formato (ver src/lib/xlsx.ts). Se arma en memoria: una lista de un gimnasio. */
export async function listXlsx(ctx: AuthContext, kind: string, params: URLSearchParams) {
  const type = z.enum(EXPORT_KINDS).parse(kind);
  let header: string[] = [];
  const rows: string[][] = [];
  for await (const row of listRows(ctx, type, params)) {
    if (!header.length) header = row;
    else rows.push(row);
  }
  const sheet = SHEETS[type];
  const stamp = new Date().toLocaleString("es-GT", { timeZone: "America/Guatemala", hour12: false });
  return buildXlsx({
    sheetName: sheet.title,
    title: `${ctx.gym.name} · ${sheet.title}`,
    subtitle: `Generado el ${stamp} (hora de Guatemala) · ${rows.length} ${rows.length === 1 ? "fila" : "filas"}`,
    header,
    rows,
    moneyColumns: sheet.money,
    integerColumns: sheet.integer,
  });
}
