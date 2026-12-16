import Image from "next/image";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { PrintButton } from "@/components/print-button";
export default async function PrintQr({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  const customer = await getDb().customer.findFirst({
    where: { id, gymId: ctx.gym.id, isActive: true, qrToken: { not: null } },
    select: { code: true, firstName: true, lastName: true, qrVersion: true },
  });
  if (!customer) notFound();
  return (
    <>
      <article className="qr-print">
        <h1>{ctx.gym.name}</h1>
        <p>
          {customer.firstName} {customer.lastName}
        </p>
        <Image
          priority
          unoptimized
          src={`/api/customers/${id}/qr?v=${customer.qrVersion}`}
          alt="Credencial QR"
          width={300}
          height={300}
        />
        <strong>{customer.code}</strong>
        <p>Credencial personal · Vigencia sujeta a membresía</p>
      </article>
      <PrintButton />
    </>
  );
}
