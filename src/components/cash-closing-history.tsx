import { formatDateTime, formatMoney } from "@/lib/format";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { Wallet } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { RecordForm } from "@/components/record-form";

type Shift = Prisma.CashShiftGetPayload<{
  include: {
    actor: { select: { name: true } };
    closingCorrections: { include: { actor: { select: { name: true } } } };
  };
}>;
const date = (at: Date) => formatDateTime(at);

export function CashClosingHistory({ shifts, admin }: { shifts: Shift[]; admin: boolean }) {
  return (
    <section className="card record-card">
      <h2>Últimos 50 turnos {admin ? "del gimnasio" : "propios"}</h2>
      {shifts.map((s) => {
        const current = s.closingCorrections.at(-1);
        return (
          <details key={s.id}>
            <summary>
              {s.actor.name} · {date(s.openedAt)} · {s.closedAt ? "Cerrado" : "Abierto"} · {s.id}
            </summary>
            <p>
              Fondo: {formatMoney(s.opening)} · Esperado original:{" "}
              {s.expected ? formatMoney(s.expected) : "Pendiente de cierre"}
            </p>
            {s.closedAt ? (
              <>
                <p>
                  Cierre original: {date(s.closedAt)} · Contado {formatMoney(s.counted!)} · Diferencia{" "}
                  {formatMoney(s.difference!)}
                </p>
                <p>Observación original: {s.note || "Sin observación"}</p>
                <p>
                  Contado vigente: {formatMoney(current?.counted ?? s.counted!)} · Diferencia vigente:{" "}
                  {formatMoney(current?.difference ?? s.difference!)}
                </p>
                {s.closingCorrections.map((c) => (
                  <div key={c.id}>
                    <p>
                      Corrección {c.revision} · {c.id} · {c.actor.name} · {date(c.createdAt)}
                    </p>
                    <p>
                      Contado {formatMoney(c.previousCounted)} → {formatMoney(c.counted)} · Diferencia{" "}
                      {formatMoney(c.previousDifference)} → {formatMoney(c.difference)}
                    </p>
                    <p>Motivo: {c.reason}</p>
                  </div>
                ))}
                {admin && (
                  <div className="no-print">
                    <h3>Corregir contado del cierre</h3>
                    <p>
                      Conserva el cierre original y registra una nueva versión con responsable y motivo. El turno
                      permanece cerrado; no cambia el esperado, los cobros ni los movimientos.
                    </p>
                    <RecordForm
                      key={current?.revision ?? 0}
                      operation="cash-correction"
                      hidden={{ cashShiftId: s.id, revision: String(current?.revision ?? 0), requestKey: randomUUID() }}
                      fields={[
                        {
                          name: "counted",
                          label: "Contado corregido Q",
                          value: (current?.counted ?? s.counted!).toFixed(2),
                          required: true,
                        },
                        {
                          name: "reason",
                          label: "Motivo de corrección (mínimo 10 caracteres)",
                          required: true,
                          maxLength: 500,
                        },
                      ]}
                      submit="Registrar corrección de cierre"
                    />
                  </div>
                )}
              </>
            ) : (
              <p>El turno debe estar cerrado antes de registrar una corrección.</p>
            )}
          </details>
        );
      })}
      {!shifts.length && (
        <EmptyState
          icon={Wallet}
          title="Aún no hay turnos"
          hint="Los turnos de caja abiertos y cerrados aparecerán aquí."
        />
      )}
    </section>
  );
}
