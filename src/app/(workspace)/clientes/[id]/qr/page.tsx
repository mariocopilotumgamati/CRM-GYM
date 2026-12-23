import Image from "next/image";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { PrintButton } from "@/components/print-button";
import { getPrintableCredential } from "@/services/customers";
export default async function PrintQr({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  const customer = await getPrintableCredential(ctx, id);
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
