"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useDebounced } from "@/lib/use-debounced";
import { archiveCustomersAction } from "@/app/(workspace)/clientes/(lista)/actions";
import { CopyButton } from "@/components/copy-button";
import { EmptyState } from "@/components/empty-state";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  HeartPulse,
  LayoutGrid,
  Users,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  Rows3,
  Search,
  UserCheck,
  UserRound,
  X,
} from "lucide-react";
import { Pill } from "@/components/status-pill";
import { formatDateTime, formatPhone } from "@/lib/format";
import { DataTable } from "@/components/data-table";
import type { MessageTemplateKey } from "@/lib/message-templates";

// Se descargan solo cuando se usan: tablero, envío por WhatsApp y actividad del resumen.
const CustomerBoard = dynamic(() => import("@/components/customer-board").then((m) => m.CustomerBoard), {
  loading: () => <i className="skeleton skeleton-card" role="status" aria-label="Cargando tablero" />,
});
const WhatsAppQuickSend = dynamic(() => import("@/components/whatsapp-quick-send").then((m) => m.WhatsAppQuickSend));
const CustomerActivity = dynamic(() => import("@/components/customer-activity").then((m) => m.CustomerActivity), {
  loading: () => <i className="skeleton skeleton-line" role="status" aria-label="Cargando actividad" />,
});

export type DirectoryRow = {
  id: string;
  code: string;
  name: string;
  initials: string;
  phone: string;
  whatsapp: string;
  emergencyName: string;
  emergencyPhone: string;
  consent: boolean;
  active: boolean;
  stateKey: "active" | "expiring" | "pending" | "frozen" | "none" | "expired";
  stateLabel: string;
  tone: "ok" | "warn" | "off";
  endDate: string | null;
  daysLeft: number | null;
  plan: string | null;
  createdAt: string;
  version: number;
  membershipId: string | null;
  priceCents: number;
  createdToday: boolean;
  noVisit: boolean;
  history: { plan: string; start: string; end: string; status: string }[];
  visits: string[];
};
const filters = [
  ["all", "Todos"],
  ["today", "Nuevos hoy"],
  ["novisit", "Sin visitas 14 días"],
  ["active", "Vigentes"],
  ["expiring", "Por vencer"],
  ["pending", "Pendientes de pago"],
  ["inactive", "Sin vigencia"],
] as const;
const statusLabel: Record<string, string> = {
  ACTIVE: "Activa",
  PENDING: "Pendiente",
  EXPIRED: "Vencida",
  FROZEN: "Congelada",
  CANCELLED: "Cancelada",
};
const hue = (id: string) => [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 6;
const day = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-GT", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const when = (iso: string) =>
  new Date(iso).toLocaleString("es-GT", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guatemala" });
type Filter = (typeof filters)[number][0];
type View = "table" | "cards" | "board";

function Avatar({ row }: { row: DirectoryRow }) {
  return (
    <i className={`avatar avatar-${hue(row.id)}`} aria-hidden="true">
      {row.initials}
    </i>
  );
}
const templateFor = (row: DirectoryRow): MessageTemplateKey =>
  row.stateKey === "expiring" || row.stateKey === "expired"
    ? "renewal"
    : row.stateKey === "pending"
      ? "payment"
      : "greeting";
const canMessage = (row: DirectoryRow) => row.active && row.consent && !!row.whatsapp;

function Actions({ row, open, message }: { row: DirectoryRow; open: () => void; message: () => void }) {
  return (
    <span className="row-actions" onClick={(event) => event.stopPropagation()}>
      {canMessage(row) && (
        <button
          type="button"
          className="row-action row-action-wa"
          onClick={message}
          aria-label={`Mensaje de WhatsApp a ${row.name}`}
          title="Mensaje de WhatsApp"
        >
          <MessageCircle size={15} aria-hidden="true" />
          <span>WhatsApp</span>
        </button>
      )}
      <a
        className="row-action"
        href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}
        aria-label={`Llamar a ${row.name}`}
        title="Llamar"
      >
        <Phone size={15} aria-hidden="true" />
        <span>Llamar</span>
      </a>
      {row.active && (
        <Link
          className="row-action"
          href={`/clientes/nuevo?customer=${row.id}`}
          aria-label={`Renovar a ${row.name}`}
          title="Renovar y cobrar"
        >
          <RefreshCw size={15} aria-hidden="true" />
          <span>Renovar</span>
        </Link>
      )}
      {row.active && row.consent && row.whatsapp && (
        <Link
          className="row-action row-action-qr"
          href={`/clientes/${row.id}#whatsapp`}
          aria-label={`Enviar QR por WhatsApp a ${row.name}`}
          title="Enviar QR por WhatsApp"
        >
          <QrCode size={15} aria-hidden="true" />
          <span>QR</span>
        </Link>
      )}
      <button
        type="button"
        className="row-action row-action-summary"
        onClick={open}
        aria-label={`Ver resumen de ${row.name}`}
        title="Ver resumen"
      >
        <Search size={15} aria-hidden="true" />
        <span>Resumen</span>
      </button>
      <Link
        className="row-action"
        href={`/clientes/${row.id}`}
        aria-label={`Abrir perfil de ${row.name}`}
        title="Perfil y edición"
      >
        <UserRound size={15} aria-hidden="true" />
        <span>Perfil</span>
      </Link>
    </span>
  );
}

type RowProps = {
  row: DirectoryRow;
  admin: boolean;
  picked: boolean;
  open: (row: DirectoryRow) => void;
  toggle: (id: string) => void;
  message: (row: DirectoryRow) => void;
};
const toneOf = (row: DirectoryRow) => (row.tone === "off" ? "neutral" : row.tone === "warn" ? "warn" : "ok");

// Memorizadas: al escribir o seleccionar solo se vuelve a dibujar la fila que cambia.
const TableRow = memo(function TableRow({ row, admin, picked, open, toggle, message }: RowProps) {
  return (
    <tr className="is-clickable" onClick={() => open(row)} data-selected={picked || undefined}>
      {admin && (
        <td className="select-cell" onClick={(event) => event.stopPropagation()}>
          <input
            type="checkbox"
            checked={picked}
            onChange={() => toggle(row.id)}
            aria-label={`Seleccionar a ${row.name}`}
          />
        </td>
      )}
      <td>
        <span className="person-cell">
          <Avatar row={row} />
          <span>
            <button type="button" className="name-button" title={row.name} onClick={() => open(row)}>
              {row.name}
            </button>
          </span>
        </span>
      </td>
      <td>
        <span className="code-chip">{row.code}</span>
      </td>
      <td>
        <span className="contact-cell">
          <Phone size={14} strokeWidth={1.75} aria-hidden="true" />
          <a
            className="record-link"
            href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}
            onClick={(event) => event.stopPropagation()}
          >
            {row.phone}
          </a>
          <CopyButton value={row.phone} label="teléfono" />
        </span>
      </td>
      <td>
        <Pill tone={toneOf(row)}>{row.stateLabel}</Pill>
      </td>
      <td className="actions-cell">
        <Actions row={row} open={() => open(row)} message={() => message(row)} />
      </td>
    </tr>
  );
});
const CardRow = memo(function CardRow({ row, admin, picked, open, toggle, message }: RowProps) {
  return (
    <article className="card customer-card is-clickable" onClick={() => open(row)}>
      <div className="customer-card-head">
        {admin && (
          <span className="select-cell" onClick={(event) => event.stopPropagation()}>
            <input
              type="checkbox"
              checked={picked}
              onChange={() => toggle(row.id)}
              aria-label={`Elegir a ${row.name}`}
            />
          </span>
        )}
        <Avatar row={row} />
        <div>
          <button type="button" className="name-button" onClick={() => open(row)}>
            {row.name}
          </button>
          <small>
            <span className="code-chip">{row.code}</span>
          </small>
        </div>
      </div>
      <Pill tone={toneOf(row)}>{row.stateLabel}</Pill>
      <p className="customer-card-meta">
        <Phone size={14} aria-hidden="true" />
        {formatPhone(row.phone)}
      </p>
      {row.visits[0] && (
        <p className="customer-card-meta">
          <UserCheck size={14} aria-hidden="true" />
          Último ingreso: {formatDateTime(row.visits[0])}
        </p>
      )}
      <Actions row={row} open={() => open(row)} message={() => message(row)} />
    </article>
  );
});

type DirectoryProps = {
  rows: DirectoryRow[];
  query: string;
  archived: boolean;
  filter: Filter;
  view: View;
  counts: Record<Filter, number>;
  page: number;
  pageSize: number;
  gym: string;
  today: string;
  admin: boolean;
};

/** Búsqueda, filtro, vista y página viven en la URL: se pueden compartir, recargar y volver atrás. */
export function CustomerDirectory({
  rows,
  query,
  archived,
  filter: initialFilter,
  view: initialView,
  counts,
  page,
  pageSize,
  gym,
  today,
  admin,
}: DirectoryProps) {
  const [sendTo, setSendTo] = useState<DirectoryRow | null>(null);
  const [text, setText] = useState(query);
  // Estado local para responder al instante mientras el servidor trae la página nueva.
  const [pendingFilter, setFilter] = useState<Filter>(initialFilter);
  const [pendingView, setView] = useState<View>(initialView);
  const [loading, startNavigation] = useTransition();
  // Mientras navega se muestra lo elegido; después manda la URL (también al volver atrás).
  const filter = loading ? pendingFilter : initialFilter,
    view = loading ? pendingView : initialView;
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, startArchive] = useTransition();
  const confirm = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [selected, setSelected] = useState<DirectoryRow | null>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const search = useDebounced(text.trim(), 300);
  const href = useCallback(
    (next: { q?: string; status?: "active" | "archived"; filter?: Filter; view?: View; page?: number }) => {
      const q = next.q ?? text.trim(),
        status = next.status ?? (archived ? "archived" : "active"),
        f = next.filter ?? filter,
        v = next.view ?? view,
        n = next.page ?? 1;
      const params = new URLSearchParams({
        ...(q ? { q } : {}),
        ...(status === "archived" ? { status } : {}),
        ...(f !== "all" ? { filter: f } : {}),
        ...(v !== "table" ? { view: v } : {}),
        ...(n > 1 ? { page: String(n) } : {}),
      });
      return `/clientes${params.size ? `?${params}` : ""}`;
    },
    [text, archived, filter, view],
  );
  const go = useCallback((url: string) => startNavigation(() => router.replace(url, { scroll: false })), [router]);
  // Al dejar de escribir, la búsqueda se resuelve en el servidor sobre todo el directorio.
  useEffect(() => {
    if (search !== query) go(href({ q: search }));
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps
  const chooseFilter = (key: Filter) => {
    setFilter(key);
    setPicked(new Set());
    go(href({ filter: key }));
  };
  const chooseView = (key: View) => {
    setView(key);
    go(href({ view: key, page }));
  };
  const visible = rows;
  const total = counts[initialFilter],
    first = total ? (page - 1) * pageSize + 1 : 0,
    last = Math.min(total, page * pageSize),
    pages = Math.max(1, Math.ceil(total / pageSize));
  // Las acciones en lote solo tocan lo seleccionado que sigue a la vista.
  const chosen = admin && view !== "board" ? visible.filter((row) => picked.has(row.id)) : [];
  const allPicked = !!visible.length && visible.every((row) => picked.has(row.id));
  const toggle = useCallback(
    (id: string) =>
      setPicked((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );
  const archive = () =>
    startArchive(async () => {
      const result = await archiveCustomersAction(chosen.map((row) => ({ id: row.id, version: row.version })));
      confirm.current?.close();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(`${result.archived} ${result.archived === 1 ? "socio archivado" : "socios archivados"}.`);
      setPicked(new Set());
      router.refresh();
    });
  const open = useCallback((row: DirectoryRow) => {
    setSelected(row);
    panel.current?.showModal();
  }, []);
  const link = (status: "active" | "archived") => href({ status });

  return (
    <>
      <div className="directory-bar">
        <form
          className="directory-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            go(href({ q: text.trim() }));
          }}
        >
          <Search size={16} aria-hidden="true" />
          <input
            className="input"
            name="q"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={100}
            placeholder="Nombre, teléfono o código"
            aria-label="Buscar clientes"
          />
          {text && (
            <button type="button" className="directory-clear" onClick={() => setText("")} aria-label="Limpiar búsqueda">
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </form>
        <div className="segmented" role="group" aria-label="Estado del directorio">
          <Link className="segment" aria-current={!archived ? "page" : undefined} href={link("active")}>
            Activos
          </Link>
          <Link className="segment" aria-current={archived ? "page" : undefined} href={link("archived")}>
            Archivados
          </Link>
        </div>
        <div className="segmented view-toggle" role="group" aria-label="Vista">
          <button
            type="button"
            className="segment"
            aria-pressed={view === "table"}
            onClick={() => chooseView("table")}
            aria-label="Vista de tabla"
            title="Tabla"
          >
            <Rows3 size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="segment"
            aria-pressed={view === "cards"}
            onClick={() => chooseView("cards")}
            aria-label="Vista de tarjetas"
            title="Tarjetas"
          >
            <LayoutGrid size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="segment"
            aria-pressed={view === "board"}
            onClick={() => chooseView("board")}
            aria-label="Vista de tablero"
            title="Tablero por estado"
          >
            <Columns3 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="chips" role="group" aria-label="Filtrar por membresía">
        {filters.map(([key, label]) => (
          <button
            type="button"
            key={key}
            className="chip"
            aria-pressed={filter === key}
            onClick={() => chooseFilter(key)}
          >
            {label} <span className="chip-count">{counts[key]}</span>
          </button>
        ))}
      </div>

      {loading && (
        <p className="sr-only" role="status">
          Actualizando directorio…
        </p>
      )}
      {!visible.length && (
        <EmptyState
          kind={text || pendingFilter !== "all" ? "filtered" : "empty"}
          onClear={() => {
            setText("");
            setFilter("all");
          }}
          icon={Users}
          title="No se encontraron clientes"
          hint="Cambia la búsqueda o los filtros, o registra un socio nuevo con «Inscribir socio»."
        />
      )}
      {!!visible.length && view === "board" && <CustomerBoard rows={visible} open={open} message={setSendTo} />}
      {!!visible.length && view !== "board" && (
        <div className="directory-views" data-view={view}>
          <DataTable label="Directorio de clientes" card className="directory-table">
            <thead>
              <tr>
                {admin && (
                  <th className="select-cell">
                    <input
                      type="checkbox"
                      checked={allPicked}
                      onChange={() => setPicked(allPicked ? new Set() : new Set(visible.map((row) => row.id)))}
                      aria-label="Seleccionar todos los visibles"
                    />
                  </th>
                )}
                <th>Cliente</th>
                <th>Código</th>
                <th>Teléfono</th>
                <th>Membresía</th>
                <th>
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <TableRow
                  key={row.id}
                  row={row}
                  admin={admin}
                  picked={picked.has(row.id)}
                  open={open}
                  toggle={toggle}
                  message={setSendTo}
                />
              ))}
            </tbody>
          </DataTable>
          <div className="customer-cards">
            {visible.map((row) => (
              <CardRow
                key={row.id}
                row={row}
                admin={admin}
                picked={picked.has(row.id)}
                open={open}
                toggle={toggle}
                message={setSendTo}
              />
            ))}
          </div>
        </div>
      )}
      <nav className="record-pagination" aria-label="Páginas del directorio" aria-busy={loading || undefined}>
        <p className="record-help" aria-live="polite">
          {total ? `Mostrando ${first}–${last} de ${total}` : "Sin resultados"}
        </p>
        {pages > 1 && (
          <span className="segmented">
            {page > 1 ? (
              <Link className="segment" href={href({ page: page - 1 })} scroll={false} aria-label="Página anterior">
                <ChevronLeft size={16} aria-hidden="true" /> Anterior
              </Link>
            ) : (
              <span className="segment" aria-disabled="true">
                <ChevronLeft size={16} aria-hidden="true" /> Anterior
              </span>
            )}
            <span className="segment" aria-current="page">
              {page} / {pages}
            </span>
            {page < pages ? (
              <Link className="segment" href={href({ page: page + 1 })} scroll={false} aria-label="Página siguiente">
                Siguiente <ChevronRight size={16} aria-hidden="true" />
              </Link>
            ) : (
              <span className="segment" aria-disabled="true">
                Siguiente <ChevronRight size={16} aria-hidden="true" />
              </span>
            )}
          </span>
        )}
      </nav>

      <dialog
        ref={panel}
        className="drawer drawer-narrow"
        aria-label="Resumen del cliente"
        onClick={(event) => {
          if (event.target === panel.current) panel.current?.close();
        }}
      >
        {selected && (
          <div className="drawer-form">
            <header className="drawer-header">
              <Avatar row={selected} />
              <div>
                <h2>{selected.name}</h2>
                <p>
                  {selected.code} · Alta {day(selected.createdAt.slice(0, 10))}
                </p>
              </div>
              <button
                type="button"
                className="drawer-close"
                onClick={() => panel.current?.close()}
                aria-label="Cerrar panel"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            <div className="drawer-scroll detail-sections">
              <section>
                <h3>Membresía actual</h3>
                <p>
                  <Pill tone={selected.tone === "off" ? "neutral" : selected.tone === "warn" ? "warn" : "ok"}>
                    {selected.stateLabel}
                  </Pill>
                </p>
                {selected.plan && (
                  <p>
                    {selected.plan}
                    {selected.endDate && (
                      <>
                        {" "}
                        · vence {day(selected.endDate)}
                        {selected.daysLeft !== null && selected.daysLeft >= 0 && (
                          <>
                            {" "}
                            ({selected.daysLeft} {selected.daysLeft === 1 ? "día" : "días"})
                          </>
                        )}
                      </>
                    )}
                  </p>
                )}
              </section>
              <section>
                <h3>Contacto</h3>
                <p>
                  <Phone size={14} aria-hidden="true" />{" "}
                  <a className="record-link" href={`tel:${selected.phone.replace(/[^\d+]/g, "")}`}>
                    {selected.phone}
                  </a>
                  <CopyButton value={selected.phone} label="teléfono" />
                </p>
                {selected.whatsapp && (
                  <p>
                    <MessageCircle size={14} aria-hidden="true" /> {selected.whatsapp}
                    <CopyButton value={selected.whatsapp} label="WhatsApp" /> ·{" "}
                    {selected.consent ? "autoriza WhatsApp" : "sin autorización de WhatsApp"}
                  </p>
                )}
              </section>
              {(selected.emergencyName || selected.emergencyPhone) && (
                <section>
                  <h3>Contacto de emergencia</h3>
                  <p>
                    <HeartPulse size={14} aria-hidden="true" /> {selected.emergencyName || "Sin nombre"}
                    {selected.emergencyPhone && (
                      <>
                        {" "}
                        ·{" "}
                        <a className="record-link" href={`tel:${selected.emergencyPhone.replace(/[^\d+]/g, "")}`}>
                          {selected.emergencyPhone}
                        </a>
                        <CopyButton value={selected.emergencyPhone} label="teléfono de emergencia" />
                      </>
                    )}
                  </p>
                </section>
              )}
              <section>
                <h3>Actividad</h3>
                <CustomerActivity key={selected.id} id={selected.id} />
              </section>
              <section>
                <h3>Historial de membresías</h3>
                {selected.history.length ? (
                  <ul className="detail-list">
                    {selected.history.map((h, index) => (
                      <li key={index}>
                        <strong>{h.plan}</strong>
                        <span>
                          {day(h.start)} – {day(h.end)} · {statusLabel[h.status] ?? h.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="home-empty">Sin membresías registradas.</p>
                )}
              </section>
              <section>
                <h3>Últimas visitas</h3>
                {selected.visits.length ? (
                  <ul className="detail-list">
                    {selected.visits.map((v, index) => (
                      <li key={index}>
                        <span>{when(v)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="home-empty">Aún no registra visitas.</p>
                )}
              </section>
            </div>
            <footer className="drawer-footer">
              {selected.active && selected.consent && selected.whatsapp && (
                <Link className="button button-outline button-default" href={`/clientes/${selected.id}#whatsapp`}>
                  <QrCode size={16} aria-hidden="true" /> Enviar QR
                </Link>
              )}
              {canMessage(selected) && (
                <button
                  type="button"
                  className="button button-outline button-default"
                  onClick={() => {
                    panel.current?.close();
                    setSendTo(selected);
                  }}
                >
                  <MessageCircle size={16} aria-hidden="true" /> WhatsApp
                </button>
              )}
              <Link className="button button-outline button-default" href={`/clientes/${selected.id}`}>
                Abrir perfil y editar
              </Link>
              {selected.active && (
                <Link className="button button-primary button-default" href={`/clientes/nuevo?customer=${selected.id}`}>
                  Renovar y cobrar
                </Link>
              )}
            </footer>
          </div>
        )}
      </dialog>
      {!!chosen.length && (
        <div className="bulk-bar" role="toolbar" aria-label="Acciones en lote">
          <strong>
            {chosen.length} {chosen.length === 1 ? "seleccionado" : "seleccionados"}
          </strong>
          <a
            className="button button-outline button-default"
            href={`/api/export/customers?${new URLSearchParams({ status: archived ? "archived" : "active", ids: chosen.map((row) => row.id).join(",") })}`}
            download
          >
            <Download size={15} aria-hidden="true" /> Exportar CSV
          </a>
          {!archived && (
            <button
              type="button"
              className="button button-outline button-default"
              onClick={() => confirm.current?.showModal()}
            >
              <Archive size={15} aria-hidden="true" /> Archivar
            </button>
          )}
          <button
            type="button"
            className="drawer-close"
            onClick={() => setPicked(new Set())}
            aria-label="Quitar selección"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      <dialog ref={confirm} className="confirm-dialog" aria-label="Confirmar archivado">
        <h2>
          Archivar {chosen.length} {chosen.length === 1 ? "socio" : "socios"}
        </h2>
        <p>Conservan su historial y dejan de aparecer como activos. Desde la app no se pueden reactivar.</p>
        <div>
          <button
            type="button"
            className="button button-outline button-default"
            onClick={() => confirm.current?.close()}
          >
            Cancelar
          </button>
          <button type="button" className="button button-primary button-default" onClick={archive} disabled={busy}>
            {busy ? "Archivando…" : "Archivar"}
          </button>
        </div>
      </dialog>
      {sendTo && (
        <WhatsAppQuickSend
          key={sendTo.id}
          target={{
            id: sendTo.id,
            name: sendTo.name,
            whatsapp: sendTo.whatsapp,
            endDate: sendTo.endDate,
            template: templateFor(sendTo),
          }}
          gym={gym}
          today={today}
          onClose={() => setSendTo(null)}
        />
      )}
    </>
  );
}
