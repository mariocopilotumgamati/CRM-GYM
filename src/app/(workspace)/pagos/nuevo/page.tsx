import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { PaymentForm } from "@/components/payment-form";
import { openShiftOf } from "@/lib/cash-shift";
export default async function NewPayment({ searchParams }: { searchParams: Promise<{ membership?: string }> }) {
  const ctx = await requireSession();
  const id = (await searchParams).membership;
  if (!id) notFound();
  const m = await getDb().membership.findFirst({
    where: { id, gymId: ctx.gym.id, status: "PENDING", customer: { isActive: true } },
    include: { customer: true },
  });
  if (!m) notFound();
  const shift = await openShiftOf(getDb(), ctx.gym.id, ctx.user.id);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Registrar cobro</h1>
          <p>
            {m.customer.firstName} {m.customer.lastName} · {m.planName}
          </p>
        </div>
      </div>
      <div className="card record-card">
        <p className="record-help">
          Vigencia: {m.startDate.toISOString().slice(0, 10)} al {m.endDate.toISOString().slice(0, 10)}. El importe se
          toma del contrato guardado.
        </p>
        <PaymentForm
          membershipId={m.id}
          requestKey={randomUUID()}
          amount={m.appliedPrice.toFixed(2)}
          shiftOpen={!!shift}
        />
      </div>
    </>
  );
}
