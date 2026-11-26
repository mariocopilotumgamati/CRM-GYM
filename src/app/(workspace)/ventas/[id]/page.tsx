import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { PrintButton } from "@/components/print-button";
export default async function SaleDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession(); const { id } = await params;
  const sale = await getDb().sale.findFirst({ where: { id, gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) }, include: { items: true, payment: true, actor: { select: { name: true } } } });
  if (!sale) notFound();
  return <><article className="card record-card receipt"><h1>Recibo de venta</h1><p>{ctx.gym.name} · {sale.id}</p><p>No es factura fiscal FEL.</p><p>{sale.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })} · {sale.actor.name}</p><dl className="settings-details">{sale.items.map(i => <div key={i.id}><dt>{i.name} × {i.quantity}</dt><dd>Q {i.price.toFixed(2)} c/u · Q {i.price.mul(i.quantity).toFixed(2)}</dd></div>)}</dl><h2>Total Q {sale.total.toFixed(2)}</h2><p>Efectivo confirmado · Pago {sale.payment?.id}</p><div className="no-print"><PrintButton /></div></article><Link href="/ventas" className="record-link no-print">Volver a ventas</Link></>;
}
