"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { DirectoryRow } from "@/components/customer-directory";

const columns: { key: DirectoryRow["stateKey"]; label: string; tone: "ok" | "warn" | "off" }[] = [
  { key: "pending", label: "Pendiente de pago", tone: "warn" },
  { key: "active", label: "Vigentes", tone: "ok" },
  { key: "expiring", label: "Por vencer", tone: "warn" },
  { key: "expired", label: "Vencidos", tone: "off" },
  { key: "frozen", label: "Congelados", tone: "warn" },
  { key: "none", label: "Sin membresía", tone: "off" },
];
const money = (cents: number) =>
  (cents / 100).toLocaleString("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Socios agrupados por estado. El estado sale de pagos y fechas, así que no se arrastra:
 * cada tarjeta ofrece la acción que de verdad lo cambia.
 */
export function CustomerBoard({
  rows,
  open,
  message,
}: {
  rows: DirectoryRow[];
  open: (row: DirectoryRow) => void;
  message: (row: DirectoryRow) => void;
}) {
  return (
    <div className="board" role="region" aria-label="Tablero de socios por estado" tabIndex={0}>
      {columns.map((column) => {
        const list = rows.filter((row) => row.stateKey === column.key);
        if (!list.length && column.key === "frozen") return null;
        const total = list.reduce((sum, row) => sum + row.priceCents, 0);
        return (
          <section key={column.key} className={`board-column board-${column.tone}`} aria-label={column.label}>
            <header>
              <h3>{column.label}</h3>
              <span className="chip-count">{list.length}</span>
              {total > 0 && <small title="Suma del precio de la membresía de cada socio">Q {money(total)}</small>}
            </header>
            {list.map((row) => (
              <article key={row.id} className="card board-card">
                <button type="button" className="name-button" onClick={() => open(row)}>
                  {row.name}
                </button>
                <p>
                  {row.plan ?? row.code}
                  {row.daysLeft !== null && row.daysLeft >= 0 && (
                    <>
                      {" "}
                      · {row.daysLeft} {row.daysLeft === 1 ? "día" : "días"}
                    </>
                  )}
                </p>
                <div className="board-actions">
                  {column.key === "pending" && row.active && row.membershipId && (
                    <Link className="row-action" href={`/pagos/nuevo?membership=${row.membershipId}`}>
                      Cobrar
                    </Link>
                  )}
                  {column.key !== "pending" && column.key !== "frozen" && row.active && (
                    <Link className="row-action" href={`/clientes/nuevo?customer=${row.id}`}>
                      {column.key === "none" ? "Inscribir" : "Renovar"}
                    </Link>
                  )}
                  {column.key === "frozen" && (
                    <Link className="row-action" href={`/clientes/${row.id}`}>
                      Ver ficha
                    </Link>
                  )}
                  {row.active && row.consent && row.whatsapp && (
                    <button
                      type="button"
                      className="row-action row-action-wa"
                      onClick={() => message(row)}
                      aria-label={`Avisar por WhatsApp a ${row.name}`}
                    >
                      <MessageCircle size={14} aria-hidden="true" />
                      Avisar
                    </button>
                  )}
                </div>
              </article>
            ))}
            {!list.length && <p className="home-empty">Sin socios.</p>}
          </section>
        );
      })}
    </div>
  );
}
