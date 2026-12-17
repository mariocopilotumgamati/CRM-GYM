import Link from "next/link";
import { formatCivilDate } from "@/lib/format";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { todayGuatemala } from "@/lib/membership-rules";
import { loadEnrollmentOptions } from "@/services/enrollment-options";
import { QuickCustomerForm } from "@/components/quick-customer-form";

export default async function NewCustomer({
  searchParams,
}: {
  searchParams: Promise<{ customer?: string; aviso?: string }>;
}) {
  const ctx = await requireSession();
  const params = await searchParams;
  const db = getDb();
  const today = todayGuatemala();
  const [options, customer] = await Promise.all([
    loadEnrollmentOptions(ctx),
    params.customer
      ? db.customer.findFirst({
          where: { id: params.customer, gymId: ctx.gym.id, isActive: true },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            memberships: {
              where: {
                status: { in: ["PENDING", "ACTIVE", "FROZEN"] },
                endDate: { gte: new Date(`${today}T00:00:00Z`) },
              },
              orderBy: { endDate: "desc" },
              select: {
                id: true,
                status: true,
                planName: true,
                endDate: true,
                payments: { where: { status: { in: ["PENDING", "CONFIRMED"] } }, select: { id: true } },
              },
            },
          },
        })
      : null,
  ]);
  if (params.customer && !customer) notFound();
  const name = customer ? `${customer.firstName} ${customer.lastName}` : "";
  const last = customer?.memberships[0];
  const startDate = last ? new Date(last.endDate.getTime() + 86400000).toISOString().slice(0, 10) : today;
  const unpaid = customer?.memberships.filter((m) => m.status === "PENDING" && !m.payments.length) ?? [];

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            {customer ? `Renovar: ${name}` : "Inscribir socio"}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            {customer
              ? last
                ? `Tiene ${last.planName} hasta ${formatCivilDate(last.endDate)}.`
                : "No tiene una membresía vigente."
              : "Registra, elige el plan y cobra en una sola pantalla."}
          </p>
        </div>
      </div>
      {params.aviso === "cobro" && (
        <p className="form-error" role="alert">
          El cliente quedó guardado, pero el cobro no se completó. Revisa abajo antes de repetirlo.
        </p>
      )}
      {unpaid.map((m) => (
        <p className="card record-card" key={m.id}>
          Hay una solicitud sin cobrar: {m.planName}.{" "}
          <Link className="record-link" href={`/pagos/nuevo?membership=${m.id}`}>
            Cobrar solicitud pendiente
          </Link>
        </p>
      ))}
      <QuickCustomerForm
        key={customer?.id ?? "new"}
        customer={customer ? { id: customer.id, name } : undefined}
        startDate={startDate}
        requestKey={options.requestKey}
        paymentKey={options.paymentKey}
        plans={options.plans}
        promotions={options.promotions}
        shiftOpen={options.shiftOpen}
      />
    </>
  );
}
