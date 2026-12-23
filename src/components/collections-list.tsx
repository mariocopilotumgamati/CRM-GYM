"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useDebounced } from "@/lib/use-debounced";
import { AlertCircle, CalendarClock, Clock, MessageCircle, Phone, RefreshCw, Search, Wallet } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { EmptyState } from "@/components/empty-state";
import { MetricCard } from "@/components/metric-card";
import { HeroSummary } from "@/components/hero-summary";
import { StatusPill } from "@/components/status-pill";
import { operationAction } from "@/app/(workspace)/operations";
import { useActionState } from "react";
import type { CollectionRow } from "@/services/collections";
import { ActionError } from "@/components/action-error";
import { DataTable } from "@/components/data-table";
import { formatMoney } from "@/lib/format";

const filters = [
  ["all", "Todos"],
  ["overdue", "Vencidas"],
  ["soon", "Vencen en 7 días"],
  ["pending", "Por cobrar"],
] as const;
const kindPill = {
  overdue: ["REJECTED", "Vencida"],
  soon: ["PENDING", "Por vencer"],
  pending: ["INFO", "Por cobrar"],
} as const;
const day = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-GT", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const when = (row: CollectionRow) =>
  row.kind === "pending"
    ? "Solicitud sin pago"
    : row.days < 0
      ? `Venció hace ${-row.days} ${row.days === -1 ? "día" : "días"}`
      : row.days === 0
        ? "Vence hoy"
        : `Vence en ${row.days} ${row.days === 1 ? "día" : "días"}`;

/** Prepara el mensaje con la acción existente; el envío real sigue siendo manual en WhatsApp. */
function Reminder({ row }: { row: CollectionRow }) {
  const [state, action, pending] = useActionState(operationAction, {});
  if (!row.canMessage)
    return (
      <span className="record-help" title="Requiere consentimiento y número de WhatsApp">
        Sin WhatsApp
      </span>
    );
  return (
    <form action={action} className="reminder-form">
      <input type="hidden" name="operation" value="message" />
      <input type="hidden" name="customerId" value={row.customerId} />
      <input type="hidden" name="requestKey" value={row.messageKey} />
      <input type="hidden" name="body" value={row.message} />
      <button
        type="submit"
        className="row-action row-action-label"
        disabled={pending}
        title="Prepara el mensaje para revisarlo antes de enviarlo"
      >
        <MessageCircle size={14} strokeWidth={1.75} aria-hidden="true" /> {pending ? "Preparando…" : "Avisar"}
      </button>
      <ActionError state={state} />
    </form>
  );
}

export function CollectionsList({
  rows,
  pendingTransfers,
}: {
  rows: CollectionRow[];
  pendingTransfers: number | null;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [text, setText] = useState("");
  const count = (key: string) => (key === "all" ? rows.length : rows.filter((r) => r.kind === key).length);
  const search = useDebounced(text);
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (filter === "all" || r.kind === filter) &&
        (!term || [r.name, r.code, r.phone].some((v) => v.toLowerCase().includes(term))),
    );
  }, [rows, filter, search]);
  const owed = rows.filter((r) => r.kind === "pending").reduce((sum, r) => sum + Number(r.price), 0);

  return (
    <>
      <HeroSummary
        label="Por cobrar"
        value={formatMoney(owed)}
        sub={`${count("overdue")} vencidas · ${count("soon")} vencen en 7 días`}
      />
      <div className="metric-grid">
        <MetricCard icon={AlertCircle} tone="bad" label="Vencidas" value={count("overdue")} />
        <MetricCard icon={CalendarClock} tone="warn" label="Vencen en 7 días" value={count("soon")} />
        <MetricCard
          icon={Wallet}
          label="Por cobrar"
          value={count("pending")}
          caption={count("pending") > 0 ? `${formatMoney(owed)} pendientes` : undefined}
        />
        {pendingTransfers !== null && (
          <MetricCard
            href="/pagos"
            icon={Clock}
            tone="warn"
            label="Transferencias por aprobar"
            value={pendingTransfers}
            caption="Revisar en Pagos"
          />
        )}
      </div>
      <div className="directory-bar">
        <div className="directory-search">
          <Search size={16} aria-hidden="true" />
          <input
            className="input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Nombre, teléfono o código"
            aria-label="Buscar en cobranza"
            maxLength={100}
          />
        </div>
      </div>
      <div className="chips" role="group" aria-label="Filtrar cobranza">
        {filters.map(([key, label]) => (
          <button type="button" key={key} className="chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label} <span className="chip-count">{count(key)}</span>
          </button>
        ))}
      </div>
      {!visible.length ? (
        <EmptyState
          kind={rows.length ? "filtered" : "empty"}
          onClear={() => {
            setFilter("all");
            setText("");
          }}
          icon={Wallet}
          title={rows.length ? "Nada con esos filtros" : "Todo al día"}
          hint={
            rows.length
              ? "Cambia el filtro o la búsqueda."
              : "No hay membresías vencidas, por vencer ni solicitudes sin cobrar."
          }
        />
      ) : (
        <DataTable label="Socios por cobrar" card stack>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Membresía</th>
              <th>Situación</th>
              <th>Referencia</th>
              <th>
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.customerId}>
                <td>
                  <Link className="name-button" href={`/clientes/${row.customerId}`}>
                    {row.name}
                  </Link>
                  <span className="meta-line">
                    <Phone size={14} strokeWidth={1.75} aria-hidden="true" />
                    {row.phone}
                    <CopyButton value={row.phone} label="teléfono" />
                  </span>
                </td>
                <td>
                  {row.plan}
                  <span className="meta-line">
                    {row.kind === "pending" ? "Sin fecha de pago" : `Hasta ${day(row.endDate)}`}
                  </span>
                </td>
                <td>
                  <StatusPill status={kindPill[row.kind][0]} label={kindPill[row.kind][1]} />
                  <span className="meta-line">{when(row)}</span>
                </td>
                <td>
                  <strong className="money">{formatMoney(row.price)}</strong>
                </td>
                <td className="actions-cell">
                  <span className="row-actions row-actions-visible">
                    {row.kind === "pending" ? (
                      <Link
                        className="row-action row-action-label"
                        href={`/pagos/nuevo?membership=${row.membershipId}`}
                      >
                        <Wallet size={14} strokeWidth={1.75} aria-hidden="true" /> Cobrar
                      </Link>
                    ) : (
                      <Link className="row-action row-action-label" href={`/clientes/nuevo?customer=${row.customerId}`}>
                        <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" /> Renovar
                      </Link>
                    )}
                    <Reminder row={row} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <p className="record-help">
        «Avisar» solo prepara el mensaje; lo revisas y lo envías tú desde WhatsApp. Se muestran vencidas de los últimos
        90 días.
      </p>
    </>
  );
}
