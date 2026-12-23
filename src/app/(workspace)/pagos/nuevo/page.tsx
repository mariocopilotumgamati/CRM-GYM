import { randomUUID } from "node:crypto";
import { formatCivilDate } from "@/lib/format";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { PaymentForm } from "@/components/payment-form";
import { getPaymentDraft } from "@/services/payments";
export default async function NewPayment({ searchParams }: { searchParams: Promise<{ membership?: string }> }) {
  const ctx = await requireSession();
  const id = (await searchParams).membership;
  if (!id) notFound();
  const draft = await getPaymentDraft(ctx, id);
  if (!draft) notFound();
  const { membership: m, shiftOpen } = draft;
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
          Vigencia: {formatCivilDate(m.startDate)} al {formatCivilDate(m.endDate)}. El importe se toma del contrato
          guardado.
        </p>
        <PaymentForm
          membershipId={m.id}
          requestKey={randomUUID()}
          amount={m.appliedPrice.toFixed(2)}
          shiftOpen={shiftOpen}
        />
      </div>
    </>
  );
}
