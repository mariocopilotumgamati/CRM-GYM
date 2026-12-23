import { formatDateTime, formatMoney, plural } from "@/lib/format";
import { HeroSummary } from "@/components/hero-summary";
import { CashClosingHistory } from "@/components/cash-closing-history";
import { CircleDollarSign } from "lucide-react";
import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth/session";
import { expectedCash, getCashBoard } from "@/services/cash";
import { RecordForm } from "@/components/record-form";
import { Pill } from "@/components/status-pill";
import { DataTable } from "@/components/data-table";
export default async function Cash() {
  const ctx = await requireSession();
  const { shift, totals, movements, refunds, history } = await getCashBoard(ctx);
  const expected = shift && totals ? expectedCash(shift.opening, totals) : null;
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Caja</h1>
          <p>Cada empleado abre y cierra su turno.</p>
        </div>
      </div>
      {shift && totals && (
        <HeroSummary
          label="Efectivo esperado"
          value={formatMoney(expected!)}
          sub={`Fondo inicial ${formatMoney(shift.opening)} · ${plural(totals.count, "cobro")}`}
        />
      )}
      <section className="card record-card">
        <h2>
          {shift ? "Mi turno abierto" : "Abrir mi turno"} {shift && <Pill tone="ok">Turno abierto</Pill>}
        </h2>
        {shift && totals ? (
          <>
            <div className="fin-grid">
              <div className="fin-tile">
                <small>Fondo inicial</small>
                <strong>{formatMoney(shift.opening)}</strong>
              </div>
              <div className="fin-tile">
                <small>Membresías en efectivo</small>
                <strong>{formatMoney(totals.memberships)}</strong>
              </div>
              <div className="fin-tile">
                <small>Productos en efectivo</small>
                <strong>{formatMoney(totals.sales)}</strong>
                <span className="fin-sub">{totals.count} cobros</span>
              </div>
              <div className="fin-tile">
                <small>Reintegros</small>
                <strong>{formatMoney(totals.refunds)}</strong>
                <span className="fin-sub">{totals.refundCount} compensaciones</span>
              </div>
              {!totals.incomes.isZero() && (
                <div className="fin-tile">
                  <small>Entradas extra</small>
                  <strong>{formatMoney(totals.incomes)}</strong>
                </div>
              )}
              {!totals.expenses.isZero() && (
                <div className="fin-tile">
                  <small>Salidas extra</small>
                  <strong>{formatMoney(totals.expenses)}</strong>
                </div>
              )}
            </div>
            <h3 className="expected-callout">
              <CircleDollarSign size={20} strokeWidth={1.75} aria-hidden="true" />
              Efectivo esperado: {formatMoney(expected!)}
            </h3>
            <RecordForm
              operation="cash-close"
              hidden={{ id: shift.id }}
              fields={[
                { name: "counted", label: "Efectivo contado Q", required: true },
                {
                  name: "note",
                  label: "Observación (obligatoria si hay diferencia)",
                  type: "textarea",
                  maxLength: 500,
                },
              ]}
              submit="Cerrar turno"
            />
          </>
        ) : (
          <>
            <p className="record-help">
              Abre antes de cobrar. Los cobros anteriores o realizados sin turno no se incorporan retroactivamente. Las
              transferencias no forman parte del efectivo.
            </p>
            <RecordForm
              operation="cash-open"
              hidden={{ requestKey: randomUUID() }}
              fields={[{ name: "opening", label: "Fondo inicial Q", required: true, value: "0.00" }]}
              submit="Abrir turno"
            />
          </>
        )}
      </section>
      {shift && ctx.user.role === "ADMIN" && (
        <section className="card record-card">
          <h2>Registrar entrada / salida extra</h2>
          <p className="record-help">Solo ADMIN. Se suma o resta del efectivo esperado al cierre.</p>
          <RecordForm
            operation="cash-movement"
            hidden={{ cashShiftId: shift.id, requestKey: randomUUID() }}
            fields={[
              {
                name: "type",
                label: "Tipo",
                type: "select",
                options: [
                  { value: "INCOME", label: "Entrada (ingreso)" },
                  { value: "EXPENSE", label: "Salida (egreso)" },
                ],
                required: true,
              },
              { name: "amount", label: "Monto Q", required: true },
              {
                name: "reason",
                label: "Motivo (mín. 10 caracteres)",
                type: "textarea",
                maxLength: 500,
                required: true,
              },
            ]}
            submit="Registrar movimiento"
          />
        </section>
      )}
      {shift && movements.length > 0 && (
        <section className="card record-card">
          <h2>Movimientos extra del turno</h2>
          <DataTable label="Movimientos extra del turno" stack>
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Monto</th>
                <th>Motivo</th>
                <th>Responsable</th>
                <th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td>
                    <Pill tone={m.type === "INCOME" ? "ok" : "bad"}>{m.type === "INCOME" ? "Entrada" : "Salida"}</Pill>
                  </td>
                  <td>
                    <strong>{formatMoney(m.amount)}</strong>
                  </td>
                  <td>{m.reason}</td>
                  <td data-label="Responsable">{m.actor.name}</td>
                  <td data-label="Fecha">{formatDateTime(m.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </section>
      )}
      {refunds.length > 0 && (
        <section className="card record-card">
          <h2>Reintegros del turno</h2>
          {refunds.map((c) => (
            <p key={c.id}>
              <a
                className="record-link"
                href={c.paymentId ? `/pagos/${c.paymentId}` : `/ventas/${c.salePayment!.saleId}`}
              >
                {c.id}
              </a>{" "}
              - {formatMoney(c.amount)} - {c.reason}
            </p>
          ))}
        </section>
      )}
      <CashClosingHistory shifts={history} admin={ctx.user.role === "ADMIN"} />
    </>
  );
}
